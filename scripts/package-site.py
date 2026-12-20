"""Build the standalone Amplify archive from the public Dhaaga entry point."""
import argparse
import json
from pathlib import Path
import re
from zipfile import ZipFile, ZIP_DEFLATED

root = Path(__file__).resolve().parents[1]
web = root / "web"
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("api", help="API Gateway origin from the ApiBaseUrl stack output")
args = parser.parse_args()
if not re.fullmatch(r"https://[a-z0-9]+\.execute-api\.[a-z0-9-]+\.amazonaws\.com", args.api):
    parser.error("Expected an HTTPS API Gateway origin without a path")

html = (web / "drive.html").read_text(encoding="utf8")
assets = set(re.findall(r'(?:href|src)="([a-zA-Z0-9._-]+\.(?:js|css))"', html))
assets.remove("config.js")
assets.update(["delhi.svg", "source-sans-3-latin.woff2", "source-sans-3-latin-ext.woff2", "source-sans-3-OFL.txt"])
archive = root / ".local" / "dhaaga-site.zip"
archive.parent.mkdir(exist_ok=True)
with ZipFile(archive, "w", ZIP_DEFLATED) as bundle:
    for filename in sorted(assets):
        bundle.write(web / filename, filename)
    bundle.writestr("config.js", "window.BLANKET_RUN_API_BASE = " + json.dumps(args.api) + ";\n")
    bundle.writestr("index.html", html)
    bundle.writestr("drive.html", html)
    bundle.writestr("robots.txt", "User-agent: *\nDisallow: /\n")
print(archive)
