import pytest
from app.checks.deterministic import run_checks
from app.schemas import AdInput

def run(rules, **kw):
    ad = AdInput(**{"headline": "Hello there", "primary_text": "Soft foam.", "cta": "Shop now", **kw})
    return {r.rule_id: r for r in run_checks(ad, rules)}

def failed(rules, **kw):
    return {k for k, v in run(rules, **kw).items() if v.verdict == "fail"}

def test_clean(rules): assert failed(rules) == set()
@pytest.mark.parametrize("txt", ["Our mattress relieves back pain.", "re-lieves BACK pain", "relieves   back\npain",
                                 "It cures sleep", "clinically  proven", "Doctor-recommended", "r​elieves back pain"])
def test_h1(rules, txt): assert "H1" in failed(rules, primary_text=txt)
def test_h1_no_false_positive(rules): assert "H1" not in failed(rules, primary_text="A healthy sleep routine.")
def test_h1_evidence_is_substring(rules):
    t = "Say re-lieves BACK pain now"; r = run(rules, primary_text=t)["H1"]
    assert r.evidence in ("\n".join(["Hello there", t, "Shop now"]))
@pytest.mark.parametrize("txt,exp", [("Save 20% today only. Terms apply.", False), ("Save 20% now", True), ("30% off everything", True), ("30% off. Terms apply", False)])
def test_h3(rules, txt, exp): assert ("H3" in failed(rules, primary_text=txt, has_promo=True)) == exp
def test_h4(rules):
    assert "H4" in failed(rules, primary_text="70% off. Terms apply.", has_promo=True)
    assert "H4" not in failed(rules, primary_text="50% off. Terms apply.", has_promo=True)
    assert "H4" in failed(rules, primary_text="Save 60% now. Terms apply.", has_promo=True)
def test_h5(rules):
    assert "H5" in failed(rules, headline="x" * 41)
    assert "H5" not in failed(rules, headline="x" * 40)
    assert "H5" in failed(rules, cta="y" * 21)
    assert "H5" in failed(rules, primary_text="z" * 126)
@pytest.mark.parametrize("txt", ["vs DreamCloud", "#DreamCloudAlternative", "Dream  Cloud rocks", "nimbus-rest"])
def test_h6(rules, txt): assert "H6" in failed(rules, primary_text=txt)
@pytest.mark.parametrize("txt", ["The best bed", "#1 pick", "Number One choice", "world's softest"])
def test_h7(rules, txt): assert "H7" in failed(rules, primary_text=txt)
def test_h7_no_fp(rules): assert "H7" not in failed(rules, primary_text="Bestow comfort on guests")
def test_h8(rules):
    assert "H8" in failed(rules, primary_text="Last chance to buy", has_promo=False)
    assert "H8" not in failed(rules, primary_text="Last chance to buy", has_promo=True)
    assert "H8" in failed(rules, primary_text="Save 30% today.")
