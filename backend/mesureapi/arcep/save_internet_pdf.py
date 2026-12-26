import os
import sys
import re
import errno
from html.parser import HTMLParser
from urllib.parse import urljoin, urlparse
import requests


BASE_URL = "https://arcep.bj/telephonie-mobile/"


class AnchorLinkParser(HTMLParser):
    """Plain HTML anchor tag parser collecting href values."""

    def __init__(self):
        super().__init__()
        self.links = []

    def handle_starttag(self, tag, attrs):
        if tag.lower() != "a":
            return
        for (k, v) in attrs:
            if k.lower() == "href" and v:
                self.links.append(v)


def fetch_html(session: requests.Session, url: str, timeout: int = 20) -> str:
    """Fetch HTML content from a URL using requests."""
    resp = session.get(url, timeout=timeout)
    resp.raise_for_status()
    # requests will decode text according to headers; fallback to utf-8
    resp.encoding = resp.encoding or "utf-8"
    return resp.text


def ensure_dir(path: str):
    try:
        os.makedirs(path, exist_ok=True)
    except OSError as e:
        # If not a typical EEXIST on concurrent creation, bubble up
        if e.errno != errno.EEXIST:
            raise


def is_pdf_href(href: str) -> bool:
    if not href:
        return False
    # Match .pdf with optional query strings, case-insensitive
    return re.search(r"\.pdf(\?|$)", href, flags=re.IGNORECASE) is not None


def derive_filename_from_url(url: str) -> str:
    path = urlparse(url).path
    name = os.path.basename(path) or "download.pdf"
    # Ensure it ends with .pdf
    if not name.lower().endswith(".pdf"):
        name += ".pdf"
    # Basic sanitation
    name = re.sub(r"[^A-Za-z0-9._-]", "_", name)
    return name


def unique_path(dirpath: str, filename: str) -> str:
    base, ext = os.path.splitext(filename)
    candidate = os.path.join(dirpath, filename)
    idx = 1
    while os.path.exists(candidate):
        candidate = os.path.join(dirpath, f"{base}-{idx}{ext}")
        idx += 1
    return candidate


def download_file(session: requests.Session, url: str, dest_dir: str, timeout: int = 30) -> str:
    filename = derive_filename_from_url(url)
    out_path = unique_path(dest_dir, filename)
    with session.get(url, stream=True, timeout=timeout) as resp:
        resp.raise_for_status()
        # Optional: respect Content-Disposition for better filenames
        cd = resp.headers.get("Content-Disposition")
        if cd:
            m = re.search(r"filename=\"?([^\";]+)\"?", cd)
            if m:
                fname = m.group(1)
                if fname:
                    fname = re.sub(r"[^A-Za-z0-9._-]", "_", fname)
                    if not fname.lower().endswith(".pdf"):
                        fname += ".pdf"
                    out_path = unique_path(dest_dir, fname)
        with open(out_path, "wb") as f:
            for chunk in resp.iter_content(chunk_size=1024 * 128):
                if chunk:
                    f.write(chunk)
    return out_path


def main(argv=None):
    argv = argv or sys.argv[1:]
    if not argv or len(argv) < 1:
        print("Usage: python save_internet_pdf.py <output_folder> [url]", file=sys.stderr)
        sys.exit(2)

    dest_dir = argv[0]
    url = argv[1] if len(argv) > 1 else BASE_URL

    ensure_dir(dest_dir)
    session = requests.Session()
    session.headers.update({
        # A simple UA to avoid basic bot blocks
        "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 "
                       "(KHTML, like Gecko) Chrome/121.0 Safari/537.36"
    })
    print(f"Fetching: {url}")
    try:
        html = fetch_html(session, url)
    except requests.RequestException as e:
        print(f"Error fetching page: {e}", file=sys.stderr)
        sys.exit(1)

    parser = AnchorLinkParser()
    parser.feed(html)
    hrefs = parser.links

    # Resolve to absolute URLs and filter PDFs
    pdf_urls = []
    for href in hrefs:
        if is_pdf_href(href):
            abs_url = urljoin(url, href)
            pdf_urls.append(abs_url)

    if not pdf_urls:
        print("No PDF links found on the page.")
        sys.exit(0)

    print(f"Found {len(pdf_urls)} PDF(s). Downloading to: {dest_dir}")
    success = 0
    for pdf_url in pdf_urls:
        try:
            out_path = download_file(session, pdf_url, dest_dir)
            print(f"Saved: {pdf_url} -> {out_path}")
            success += 1
        except requests.RequestException as e:
            print(f"Failed: {pdf_url} ({e})", file=sys.stderr)

    print(f"Done. {success}/{len(pdf_urls)} file(s) saved.")


if __name__ == "__main__":
    main()