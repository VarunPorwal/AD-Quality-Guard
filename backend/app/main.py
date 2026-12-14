import json, logging
from urllib.parse import parse_qs
from contextlib import asynccontextmanager
from fastapi import BackgroundTasks, Depends, FastAPI, File, Form, Header, HTTPException, Request, Response, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.encoders import jsonable_encoder
from fastapi.responses import StreamingResponse
from starlette.background import BackgroundTask
from pydantic import BaseModel
from sqlalchemy import func, select, text
from sqlalchemy.orm import Session

from app import db, services as svc
from app.core import auth
from app.core.config import Settings, get_settings
from app.core.logging import setup
from app.graph.build import build_graph
from app.integrations.clients import verify_slack
from app.integrations.hub import Hub, checkad_view
from app.llm.provider import build_provider
from app.llm.router import LLMRouter

log = logging.getLogger("aqg")
ROLE_NAME = {"creative_lead": "Lead", "reviewer": "Reviewer", "viewer": "Viewer"}
MAX_IMG = 5 * 1024 * 1024


class Ctx:
    def __init__(self, settings: Settings):
        self.settings = settings
        self.engine = db.make_engine(settings.database_url)
        db.Base.metadata.create_all(self.engine)
        self.Session = db.make_sessionmaker(self.engine)
        self.router = LLMRouter(build_provider(settings), settings)
        self.checkpointer = self._checkpointer()
        self.graph = build_graph(self, self.router, settings, mode="live", checkpointer=self.checkpointer)
        with self.Session() as s:
            svc.seed(s, settings)
        self.hub = Hub(self)

    def _checkpointer(self):
        if self.settings.database_url.startswith("postgres"):
            try:
                from langgraph.checkpoint.postgres import PostgresSaver
                from psycopg.rows import dict_row
                from psycopg_pool import ConnectionPool
                url = self.settings.database_url_unpooled or self.settings.database_url
                pool = ConnectionPool(url.replace("+psycopg", ""), max_size=10,
                                      kwargs={"autocommit": True, "row_factory": dict_row})
                saver = PostgresSaver(pool); saver.setup(); return saver
            except Exception as e:
                log.warning("postgres checkpointer unavailable, using in-memory: %s", e)
        from langgraph.checkpoint.memory import MemorySaver
        return MemorySaver()

    # graph deps interface (live reviews)
    def load_rulebook(self, version):
        with self.Session() as s:
            return svc.version_rules(s, svc.get_version(s, version)), svc.catalog(s)

    def load_image(self, ref):
        if not ref or not ref.startswith("db:"):
            return None
        with self.Session() as s:
            ad = s.get(db.Ad, ref[3:]); return ad.image if ad else None

    def image_from_db(self, ref):
        return None


def create_app(settings: Settings | None = None) -> FastAPI:
    cfg = settings or get_settings()

    @asynccontextmanager
    async def lifespan(app):
        setup(); app.state.ctx = Ctx(cfg); app.state.ctx.hub.start_poller(); yield; app.state.ctx.hub.stop()

    app = FastAPI(title="Ad Quality Guard", lifespan=lifespan)
    app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])

    def ctx() -> Ctx: return app.state.ctx
    def session():
        with app.state.ctx.Session() as s:
            yield s

    @app.get("/ping")
    def ping():  # keep-alive for the hosting plan; no database or model call
        return {"ok": True}

    @app.get("/health")
    def health(s: Session = Depends(session)):
        s.execute(text("select 1")); return {"status": "ok", "provider": cfg.llm_provider}

    class TokenReq(BaseModel):
        role: str

    @app.post("/auth/token")
    def token(r: TokenReq):  # demo-only role selector
        if r.role not in auth.ROLES:
            raise HTTPException(422, "bad role")
        return {"token": auth.make_token(r.role), "role": r.role}

    # ---------------- rulebooks
    class CompileReq(BaseModel):
        source_text: str
        claims: list[str] = []

    def rb_view(s, rv):
        return {"version": rv.version, "status": rv.status, "notes": rv.notes, "created_by": rv.created_by,
                "source_text": rv.source_text, "created_at": rv.created_at, "published_at": rv.published_at,
                "rules": [r.model_dump() for r in svc.version_rules(s, rv)]}

    @app.get("/rulebooks")
    def rb_list(s: Session = Depends(session), _=Depends(auth.require(*auth.ANY))):
        return [{"version": v.version, "status": v.status, "notes": v.notes, "created_at": v.created_at, "published_at": v.published_at}
                for v in s.scalars(select(db.RulebookVersion).order_by(db.RulebookVersion.version.desc()))]

    @app.post("/rulebooks/compile")
    def rb_compile(r: CompileReq, s: Session = Depends(session), role=Depends(auth.require(*auth.LEAD))):
        return rb_view(s, svc.compile_rules(ctx(), s, r.source_text, r.claims, role))

    @app.get("/rulebooks/{version}")
    def rb_get(version: int, s: Session = Depends(session), _=Depends(auth.require(*auth.ANY))):
        return rb_view(s, svc.get_version(s, version))

    class RulePatch(BaseModel):
        title: str | None = None
        params: dict | None = None
        rubric: str | None = None
        severity: str | None = None
        examples: list[dict] | None = None

    @app.patch("/rulebooks/{version}/rules/{key}")
    def rb_patch(version: int, key: str, p: RulePatch, s: Session = Depends(session), role=Depends(auth.require(*auth.LEAD))):
        return rb_view(s, svc.patch_rule(s, version, key, p.model_dump(exclude_none=True), role))

    @app.post("/rulebooks/{version}/test")
    def rb_test(version: int, s: Session = Depends(session), role=Depends(auth.require(*auth.LEAD))):
        return svc.test_change(ctx(), s, version, role)

    @app.post("/rulebooks/{version}/publish")
    def rb_publish(version: int, s: Session = Depends(session), role=Depends(auth.require(*auth.LEAD)),
                   idempotency_key: str | None = Header(default=None)):
        return svc.idempotent(s, idempotency_key, lambda: svc.publish(ctx(), s, version, role))

    @app.post("/rulebooks/{version}/rollback")
    def rb_rollback(version: int, s: Session = Depends(session), role=Depends(auth.require(*auth.LEAD)),
                    idempotency_key: str | None = Header(default=None)):
        return svc.idempotent(s, idempotency_key, lambda: svc.rollback(s, version, role))

    @app.get("/claims")
    def claims(s: Session = Depends(session), _=Depends(auth.require(*auth.ANY))):
        return svc.catalog(s)

    # ---------------- reviews
    @app.post("/reviews")
    async def reviews_create(bg: BackgroundTasks, headline: str = Form(...), primary_text: str = Form(...), cta: str = Form(...),
                             has_promo: bool = Form(False), image: UploadFile | None = File(None),
                             s: Session = Depends(session), role=Depends(auth.require(*auth.ANY))):
        data = None
        if image and image.filename:
            data = await image.read()
            if image.content_type not in ("image/png", "image/jpeg") or len(data) > MAX_IMG:
                raise HTTPException(422, "image must be PNG/JPG and <= 5MB")
        view = svc.review_view(s, svc.create_review(ctx(), s, headline, primary_text, cta, has_promo, data, role))
        if ctx().hub.slack:
            bg.add_task(ctx().hub.after_review, view["id"], "website", ROLE_NAME.get(role, role))
        return view

    @app.post("/reviews/stream")
    async def reviews_stream(headline: str = Form(...), primary_text: str = Form(...), cta: str = Form(...),
                             has_promo: bool = Form(False), image: UploadFile | None = File(None),
                             role=Depends(auth.require(*auth.ANY))):
        """Same as POST /reviews, but sends one JSON line per finished step, then the full review."""
        data = None
        if image and image.filename:
            data = await image.read()
            if image.content_type not in ("image/png", "image/jpeg") or len(data) > MAX_IMG:
                raise HTTPException(422, "image must be PNG/JPG and <= 5MB")

        done: dict = {}

        def events():
            with ctx().Session() as s:  # own session: it must outlive the request handler
                rev, state = svc.start_review(s, headline, primary_text, cta, has_promo, data, role)
                done["id"] = rev.id
                yield json.dumps({"started": rev.id, "has_image": data is not None}) + "\n"
                for ev in svc.run_review(ctx(), s, rev, state):
                    yield json.dumps(ev) + "\n"
                s.refresh(rev)
                yield json.dumps({"done": True, "review": jsonable_encoder(svc.review_view(s, rev))}) + "\n"

        def announce():
            if ctx().hub.slack and done.get("id"):
                ctx().hub.after_review(done["id"], "website", ROLE_NAME.get(role, role))

        return StreamingResponse(events(), media_type="application/x-ndjson", background=BackgroundTask(announce),
                                 headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})

    @app.get("/approved")
    def approved(s: Session = Depends(session), _=Depends(auth.require(*auth.ANY))):
        return svc.approved_ads(s)

    @app.get("/reviews/{rid}")
    def reviews_get(rid: str, s: Session = Depends(session), _=Depends(auth.require(*auth.ANY))):
        rev = s.get(db.Review, rid)
        if not rev:
            raise HTTPException(404, "not found")
        return svc.review_view(s, rev)

    @app.get("/reviews/{rid}/image")
    def reviews_image(rid: str, s: Session = Depends(session)):
        from fastapi.responses import Response
        rev = s.get(db.Review, rid); ad = s.get(db.Ad, rev.ad_id) if rev else None
        if not ad or not ad.image:
            raise HTTPException(404, "no image")
        return Response(ad.image, media_type="image/png")

    class Decision(BaseModel):
        action: str
        rule_key: str | None = None
        reason: str | None = None

    @app.post("/reviews/{rid}/decision")
    def reviews_decide(rid: str, d: Decision, bg: BackgroundTasks, s: Session = Depends(session), role=Depends(auth.require(*auth.APPROVER)),
                       idempotency_key: str | None = Header(default=None)):
        out = svc.idempotent(s, idempotency_key, lambda: svc.decide(ctx(), s, rid, d.action, d.rule_key, d.reason, role, idempotency_key))
        bg.add_task(ctx().hub.after_decision, rid)
        return out

    # ---------------- integrations (Slack, Google Sheets)
    async def slack_body(request: Request) -> dict:
        body = await request.body()
        secret = cfg.slack_signing_secret
        if not secret:
            raise HTTPException(503, "slack is not configured")
        if not verify_slack(secret, request.headers.get("x-slack-request-timestamp", ""), body,
                            request.headers.get("x-slack-signature", "")):
            raise HTTPException(401, "bad slack signature")
        return {k: v[0] for k, v in parse_qs(body.decode()).items()}

    @app.post("/integrations/slack/commands")
    async def slack_command(request: Request):
        form = await slack_body(request)
        hub = ctx().hub
        if not hub.slack:
            return {"response_type": "ephemeral", "text": "Ad Quality Guard is not connected to Slack yet."}
        hub.slack.open_view(form.get("trigger_id", ""), checkad_view(form.get("channel_id", "")))
        return Response(status_code=200)

    @app.post("/integrations/slack/interactions")
    async def slack_interaction(request: Request, bg: BackgroundTasks):
        p = json.loads((await slack_body(request)).get("payload", "{}"))
        hub, user = ctx().hub, (p.get("user") or {}).get("id", "")
        if p.get("type") == "view_submission" and p.get("view", {}).get("callback_id") == "aqg_check":
            vals = p["view"]["state"]["values"]
            get = lambda b: ((vals.get(b) or {}).get("v") or {})
            fields = {"headline": (get("headline").get("value") or "").strip(),
                      "primary_text": (get("primary_text").get("value") or "").strip(),
                      "cta": (get("cta").get("value") or "Shop now").strip(),
                      "has_promo": bool(get("promo").get("selected_options"))}
            if not fields["headline"] or not fields["primary_text"]:
                return {"response_action": "errors", "errors": {"headline": "Headline and primary text are both needed."}}
            bg.add_task(hub.check_from_slack, fields, user)
            return Response(status_code=200)
        if p.get("type") == "block_actions":
            for a in p.get("actions", []):
                action = {"aqg_approve": "APPROVE", "aqg_reject": "REJECT"}.get(a.get("action_id"))
                if action:
                    bg.add_task(hub.decide_from_slack, a.get("value", ""), action, user, p.get("response_url"))
        return Response(status_code=200)

    @app.get("/integrations/status")
    def integrations_status(_=Depends(auth.require(*auth.ANY))):
        return ctx().hub.status()

    @app.post("/integrations/sheets/sync")
    def sheets_sync(bg: BackgroundTasks, _=Depends(auth.require(*auth.APPROVER))):
        if not ctx().hub.sheets:
            raise HTTPException(503, "google sheets is not configured")
        bg.add_task(ctx().hub.sync_sheet)
        return {"started": True}

    @app.get("/queue")
    def queue(s: Session = Depends(session), _=Depends(auth.require(*auth.ANY))):
        revs = s.scalars(select(db.Review).where(db.Review.status.in_(["AWAITING_APPROVAL", "NEEDS_HUMAN"])).order_by(db.Review.created_at))
        return [svc.review_view(s, r) for r in revs]

    @app.get("/reviews")
    def reviews_list(s: Session = Depends(session), _=Depends(auth.require(*auth.ANY))):
        return [{"id": r.id, "status": r.status, "verdict": r.verdict, "created_at": r.created_at,
                 "headline": s.get(db.Ad, r.ad_id).headline, "attempts": r.attempts} for r in s.scalars(select(db.Review).order_by(db.Review.created_at.desc()).limit(50))]

    # ---------------- evals
    class EvalReq(BaseModel):
        rulebook_version: int | None = None
        baseline: bool = False
        replay: bool = False

    @app.post("/evals/run")
    def evals_run(r: EvalReq, s: Session = Depends(session), role=Depends(auth.require(*auth.LEAD))):
        v = r.rulebook_version or svc.active_version(s).version
        run, _ = svc.run_eval(ctx(), s, v, role, r.baseline, r.replay)
        return {"eval_run_id": run.id}

    def eval_view(s, run, full=True):
        m = dict(run.metrics)
        if not full:
            m.pop("disagreements", None)
        return {"id": run.id, "rulebook_version": s.get(db.RulebookVersion, run.rulebook_version_id).version, "created_at": run.created_at,
                "prompt_version": run.prompt_version, "models": run.models, "metrics": m, "per_rule": run.per_rule, "is_baseline": run.is_baseline}

    @app.get("/evals")
    def evals_list(s: Session = Depends(session), _=Depends(auth.require(*auth.ANY))):
        return [eval_view(s, r, False) for r in s.scalars(select(db.EvalRun).order_by(db.EvalRun.created_at.desc()).limit(30))]

    @app.get("/evals/candidates")
    def candidates(s: Session = Depends(session), _=Depends(auth.require(*auth.ANY))):
        return [{"id": g.id, "payload": g.payload, "expected": g.expected, "expected_verdict": g.expected_verdict}
                for g in s.scalars(select(db.GoldenAd).where(db.GoldenAd.state == "CANDIDATE"))]

    @app.post("/evals/candidates/{gid}/{action}")
    def candidate_action(gid: str, action: str, s: Session = Depends(session), role=Depends(auth.require(*auth.LEAD))):
        g = s.get(db.GoldenAd, gid)
        if not g or action not in ("accept", "dismiss"):
            raise HTTPException(404, "not found")
        g.state, g.active = ("ACCEPTED", True) if action == "accept" else ("DISMISSED", False)
        svc.audit(s, role, f"golden.{action}", "golden", gid); s.commit(); return {"id": gid, "state": g.state}

    @app.get("/evals/{eid}")
    def evals_get(eid: str, s: Session = Depends(session), _=Depends(auth.require(*auth.ANY))):
        run = s.get(db.EvalRun, eid)
        if not run:
            raise HTTPException(404, "not found")
        return eval_view(s, run)

    @app.get("/metrics/dashboard")
    def metrics(s: Session = Depends(session), _=Depends(auth.require(*auth.ANY))):
        rep = s.scalar(select(db.WeeklyReport).order_by(db.WeeklyReport.id.desc()))
        return {**svc.dashboard(s), "weekly_report": {"summary": rep.summary, "created_at": rep.created_at} if rep else None}

    @app.get("/metrics/rules")
    def metrics_rules(s: Session = Depends(session), _=Depends(auth.require(*auth.ANY))):
        rows = s.execute(select(db.RuleResultRow.rule_key, func.count()).where(db.RuleResultRow.verdict == "fail")
                         .group_by(db.RuleResultRow.rule_key).order_by(func.count().desc())).all()
        return [{"rule": r, "fails": n} for r, n in rows]

    @app.post("/reports/weekly")
    def weekly(s: Session = Depends(session), _=Depends(auth.require(*auth.LEAD))):
        r = svc.weekly_report(ctx(), s); return {"summary": r.summary, "stats": r.stats}

    @app.get("/audit")
    def audit_list(limit: int = 200, s: Session = Depends(session), _=Depends(auth.require(*auth.LEAD))):
        """Activity feed for leads. Adds the ad headline to review events and the test result to eval runs."""
        out = []
        for a in s.scalars(select(db.AuditLog).order_by(db.AuditLog.id.desc()).limit(max(1, min(limit, 500)))):
            item = {"at": a.at, "actor": a.actor, "event": a.event, "entity": a.entity, "entity_id": a.entity_id, "data": a.data}
            if a.entity == "review" and (rev := s.get(db.Review, a.entity_id)) is not None:
                ad = s.get(db.Ad, rev.ad_id)
                item["headline"] = ad.headline if ad else None
            elif a.entity == "eval" and (run := s.get(db.EvalRun, a.entity_id)) is not None:
                item["eval"] = {k: run.metrics.get(k) for k in ("verdict_agreement", "hard_false_passes", "n_ads", "provider")}
            out.append(item)
        return out

    return app


app = create_app()
