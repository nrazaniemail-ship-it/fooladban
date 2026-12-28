import subprocess, tempfile
from pathlib import Path
html = Path("index.html").read_text(encoding="utf-8")
start = html.find("<script>")
if start < 0:
    raise SystemExit("No inline application script found")
start += len("<script>")
end = html.find("</script>", start)
if end < 0:
    raise SystemExit("Inline application script is not closed")
source = html[start:end]
if not source.strip():
    raise SystemExit("Inline application script is empty")
with tempfile.NamedTemporaryFile("w", suffix=".js", encoding="utf-8") as f:
    f.write(source); f.flush()
    subprocess.run(["node", "--check", f.name], check=True)
catalog = Path("core/market-config.js").read_text(encoding="utf-8")
for key, label in (
    ("hot-rolled-black-flat", "ورق گرم تخت (ورق سیاه شیت)"),
    ("hot-rolled-black-coil", "ورق گرم کلاف (ورق سیاه رول)"),
    ("black-sheet", "ورق سیاه · عنوان عمومی؛ فرم و ابعاد الزامی"),
):
    assert key in catalog and label in catalog, f"Missing catalog entry: {key}"
assert "محصول" not in html and "محصول" not in catalog, "Legacy product terminology remains in the Persian UI"
assert "background:linear-gradient(145deg,#ffffff 0%,#f0f6fa 100%)" in html, "Settings/scenario cards must use a light surface"
assert "background:linear-gradient(145deg,var(--panel),#102035)" not in html, "Dark settings/scenario gradient remains in the UI"
market_config = Path("core/market-config.js").read_text(encoding="utf-8")
assert "#102035" not in market_config and "#0b1a2a" not in market_config, "Dark market configuration surfaces remain in the UI"
assert "p.productGrade,p.productSize,p.productManufacturer,p.specification" in html, "Product specifications are not synchronized to the API"
assert "./core/ime-catalog.js" in html, "IME identity resolver is not loaded"
assert "attachImeSymbol(spec)" in html, "Selected basket cannot attach a confirmed IME symbol"
ime = Path("core/ime-board.js").read_text(encoding="utf-8")
assert "کشف نمادها و اتصال به سبد" in ime and "/v1/catalog" in ime, "IME symbol discovery UI is not wired"
assert "FooladbanIMECatalog.mapSymbol" in ime, "IME mapping does not enforce product identity checks"
bridge = Path("bridge/ime_bridge.py").read_text(encoding="utf-8")
assert "ime_mcp" not in bridge and "GetAmareMoamelatList" in bridge, "IME bridge must use its first-party read-only adapter"
adapters = Path("workers/source-adapters.js").read_text(encoding="utf-8")
for key in ("hot-rolled-black-flat", "hot-rolled-black-coil"):
    assert key in adapters, f"Pivan adapter does not distinguish {key}"
assert "source.specification" in adapters and "wantedForm" in adapters, "Pivan specification matching is not wired"
assert "const localSources=state.products.filter(p=>p.url&&p.productKey&&p.sourceKind)" in html, "API connection must synchronize locally configured sources to D1"
assert "sheetTargets.map(p=>check(p))" in html, "API connection must independently check flat and coil sheet sources"
assert "'hot-rolled-black-flat':" in catalog and "'hot-rolled-black-coil':" in catalog, "Flat and coil variants need separate specification maps"
print("PWA inline JavaScript syntax and independent steel-sheet catalog checks passed")
