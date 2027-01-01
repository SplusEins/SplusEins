import logging
import re
from urllib.parse import unquote, urljoin

import requests
from bs4 import BeautifulSoup
from requests.auth import HTTPBasicAuth

log = logging.getLogger("sked_parser")


# Install request cache with 10 minute expiration time to avoid spamming requests
# import requests_cache
# requests_cache.install_cache(expire_after=600)

# Create a requests session with our own user agent, so it's clear who manages the automated requests.
session = requests.Session()
session.headers.update({"User-Agent": "Sked parser for spluseins.de", "From": "team@spluseins.de"})


def anchor_description(anchor_tag):
    """Link text, or the title if the text holds no name (faculty E links are just "4. Sem.")."""
    text = anchor_tag.text.strip()
    if re.sub(r"(fach)?sem(ester)?|[\W\d_]", "", text, flags=re.IGNORECASE):
        return text
    title = re.sub(r"^Stundenplan\s*", "", anchor_tag.get("title", "").strip(), flags=re.IGNORECASE)
    return title or text


def get_links(overview_url: str, auth, faculty=""):
    """Scrape all valid timetable URLS from `overview_url`.

    Args:
        overview_url (str): Faculty timetable overview URL that has all single timetable URLs on it
        auth (dict): Dict containing `user` and `pass` to access the ostfalia timetable module
        faculty (str): Faculty name. Is used for applying special scrapers based on the faculty. Defaults to "".

    Returns:
        Set[Tuple]: List of tuples with (url description, absolute url)
    """
    resp = session.get(overview_url, auth=HTTPBasicAuth(auth["user"], auth["pass"]))
    if not resp.ok:
        # 404 is an overview without plans this semester, anything else an outage
        level = logging.WARNING if resp.status_code == 404 else logging.ERROR
        log.log(level, f"{overview_url} returned {resp.status_code}")
        return set()
    # a comment that is never closed would hide all links (faculty B)
    html = re.sub(rb"<!--(?!.*?-->)", b"", resp.content, flags=re.DOTALL)
    soup = BeautifulSoup(html, "lxml")
    tables: set[tuple[str, str]] = set()
    if "Informatik" in faculty:
        valid_url_regex = re.compile(r"^https://intranet-i.ostfalia.de/fips/stundenplan/\d+(?:_[^/]+)?\.html$", re.IGNORECASE)
    else:
        valid_url_regex = re.compile(r"^https://stundenplan.ostfalia.de/\w/.+\.(html|csv)$", re.IGNORECASE)
    for anchor_tag_href in soup.find_all("a", href=True):
        absolute_url: str = urljoin(overview_url, anchor_tag_href["href"])
        # some URLs contain spaces, which is not valid and leads to errors when trying to access them,
        # so replace them with %20
        absolute_url = absolute_url.strip()
        absolute_url = absolute_url.replace(" ", "%20")
        if absolute_url.endswith("index.html"):
            continue
        if valid_url_regex.match(absolute_url):
            desc: str = anchor_description(anchor_tag_href)
            # Prepend the content of the previous paragraph to the description because it contains the real name of the plan
            if "Wirtschaft" in faculty:
                desc = anchor_tag_href.find_parent("section").find("h1").text.strip() + " " + desc  # Degree
                desc = anchor_tag_href.parent.find("h3").text.strip() + " " + desc  # Semester
                desc = anchor_tag_href.parent.find("h3").next_sibling.text.strip() + " " + desc  # Group (optional)
                desc = anchor_tag_href.parent.parent.parent.find("big").text.strip() + " " + desc  # Focus
                desc = re.sub(r"\b(\w+)\s+\1\b", r"\1", desc)  # WPF is duplicated because Focus and Semester is the same...
            if "Recht" in faculty and anchor_tag_href.parent.parent.name == "ol":
                desc = anchor_tag_href.parent.parent.previous + " " + desc
            tables.add((desc, absolute_url))
    return tables


def create_id(sked_path, faculty_short, current_sem_str, extracted_semester, label=""):
    """Create a unique ID from the `sked_path` (timetable URL) and keep it as short as possible while maintaining readability"""
    # Unqoute the URL first
    sked_path = unquote(sked_path)
    # Get a basic id from the url page, which is the last part excluding the .extension
    id_re = re.compile(r"\w/(?:.*/)?(.+?)\.+(html|csv)", re.IGNORECASE)
    m = id_re.search(sked_path)
    if m:
        sked_id = m.group(1).lower().strip()
    else:
        sked_id = label.lower().strip()

    # Replace any non alphanumeric chars with underscore and remove duplicated underscores
    sked_id = re.sub(r"\W+", "_", sked_id, flags=re.ASCII)
    sked_id = re.sub(r"_+(?=_|$)", "", sked_id)

    # Remove any strings like SoSe, WS, SS including the year from the id
    sked_id = re.sub(r"((s|w)s|(so|w)se)(_?\d+)(_\d+)?_?", "", sked_id)

    # Remove some faculty specific stuff to shorten the id:
    sked_id = sked_id.replace("semester_", "")
    sked_id = sked_id.replace("_semester", "")
    sked_id = sked_id.replace("_sem", "")
    sked_id = sked_id.replace("soziale_arbeit", "")
    sked_id = sked_id.replace("wirtschaftsingenieur_", "")
    sked_id = sked_id.replace("energie_und_gebaeudetechnik_", "")
    sked_id = sked_id.replace("bio_und_umwelttechnik_", "")
    sked_id = sked_id.replace("bachelor_of_science", "")
    sked_id = sked_id.replace("bachelor", "")
    sked_id = sked_id.replace("b_sc", "")
    sked_id = sked_id.replace("m_sc", "m")
    sked_id = sked_id.replace("master_of_science", "master")
    sked_id = sked_id.replace("energie_", "")
    sked_id = sked_id.replace("umwelt_", "")
    sked_id = sked_id.replace("stdgrp_", "")  # weird faculty S specific string
    sked_id = sked_id.replace("stjg_", "")  # weird faculty K specific string
    # Remove unneccessary chars at end or beginning of string
    sked_id = sked_id.strip("_ ")

    if isinstance(extracted_semester, int):
        # If semester was successfully extracted, scrape all single digits from ID and add extracted semester back
        sked_id = re.sub(r"(?<!\d)" + f"{extracted_semester}" + r"(?=_|$)", "", sked_id)
        sked_id = f"{sked_id}_{extracted_semester}"

    # Prefix the label with the faculty shortcut
    faculty_prefix = f"{faculty_short}_"
    if not sked_id.startswith(faculty_prefix):
        sked_id = faculty_prefix + sked_id

    # Append the current semester string (sth like ws20) at the end
    sked_id = f"{sked_id}_{current_sem_str}"
    # Again remove duplicated underscores that have been introduced by the removals before
    sked_id = re.sub(r"_+(?=_|$)", "", sked_id)
    return sked_id


# One pattern per naming convention Ostfalia uses, tried in order until one matches.
# The lookarounds keep multi digit numbers (years like WiSe2026, PO2018, WS2627, "20. Sem") out.
SEMESTER_PATTERNS = tuple(
    re.compile(pattern, re.IGNORECASE)
    for pattern in (
        r"(?<!\d)(\d)[\W_]+(?:fach)?sem",  # "1. Semester", "2. Fachsem.", "1_Sem_AE" (faculties F, S, V, W)
        r"[a-z]{2,}(\d)(?!\d)",  # "Sem1", "BM4a", "BDE6_SP", "BMRD1" (faculties E, G, M)
        r"(?<!\d)(\d)\W+html$",  # "h_stdgrp_soa_2.html" (faculties B, H, K, R)
    )
)


def extract_semester(desc, url):
    """Extract/guess the current semester from the link description or the link using regex."""
    # Find any timetables that are "Wahlpflichfächer"
    for keyword in ["wahlpflicht", "wpf"]:
        if keyword in desc.lower() or keyword in url.lower():
            return "WPF"
    # should always return none
    for keyword in ["gremien", "termine"]:
        if keyword in desc.lower() or keyword in url.lower():
            return None
    # The description is preferred because a URL is sometimes reused across terms with a stale semester in it
    for haystack in (desc, unquote(url)):
        for pattern in SEMESTER_PATTERNS:
            m = pattern.search(haystack)
            if m:
                return int(m.group(1))
    log.warning(f'Could not detect semester for "{desc}" (sked path is"{url}")')
    return None


def current_term(today):
    """`ss27` from January to June, `ws26` from July to December"""
    return f"{'ss' if today.month <= 6 else 'ws'}{today:%y}"


TERM_RE = re.compile(r"(?<![a-z])(?:ws|ss|wise|sose)(?![a-z])[\s_-]*(\d{2,})?|(?:winter|sommer)sem", re.IGNORECASE)


def detect_term(desc, url):
    """e.g. `ws26` for ws26, WS2627, WS202627 or WiSe2026, just `ws` without a year, or None"""
    m = TERM_RE.search(f"{unquote(url)} {desc}")
    if not m:
        return None
    season = "ws" if m.group(0)[0] in "wW" else "ss"
    digits = m.group(1) or ""
    return season + (digits[2:4] if digits.startswith("20") and len(digits) >= 4 else digits[:2])


def get_faculty_shortcode(desc, sked_path):
    """Extract the faculty one letter shortcode from the link description or the provided sked path"""
    shortcode = sked_path.split("/")[0]
    if len(shortcode) == 1 or shortcode.isalpha():
        return shortcode
    if "Informatik" in desc or "Digital Technologies" in desc or "Wirtschaftsinformatik" in desc:
        return "i"
    raise ValueError(f"Could not get faculty shorthand from sked path '{sked_path}' or description '{desc}'")


def optimize_label(desc, uses_shorthand_syntax, semester=None):
    """Optimize the user visible label by removing faculty names and try to use only the shorthand of that course if possible.
    `semester` is the value extract_semester() returned for this label, used to strip a bare semester number."""
    desc = desc.replace("S-", "")
    desc = desc.replace("I-", "")
    desc = desc.replace("B.Sc.", "")
    desc = desc.replace("I-M.Sc.", "")
    desc = desc.replace("Bachelor of Science", "")
    desc = desc.replace("Bachelor", "")
    desc = desc.replace("Master of Science", "")
    desc = desc.replace("Master", "")
    # e.g. "- WiSe 21/22", "BM-WiSe2026", "- Sommersemester 2027"
    desc = re.sub(r"[-\s]*(?:WiSe|SoSe|(?:Winter|Sommer)semester)\s*[\d/]+", "", desc, flags=re.IGNORECASE)
    desc = desc.replace(".csv", "")
    desc = re.sub(r"\s+", " ", desc)  # replace all (even duplicated) whitespaces by single space
    if uses_shorthand_syntax:
        # Those faculties writes their modules as "long name (shorthand) additional info"
        # So discard the long name and use only the shorthand but keep the info
        shorthand_re = re.compile(r"^.*?\((\D+?)\)(.*)$")
        m = shorthand_re.search(desc)
        if m:
            shorthand = m.group(1).strip()
            additional_stuff = m.group(2).strip()
            desc = f"{shorthand} {additional_stuff}"
    # Remove any semester related information
    desc = re.sub(r"(\d\. ?-)?-? ?\d\.?\W+(Fachs|S)em(?:ester|\.)?", "", desc)
    desc = desc.replace("Semester", "")
    # Remove trailing arrows some faculties glue onto the link text, e.g. "Fahrzeugtechnik →"
    desc = re.sub(r"[←-⇿]+$", "", desc)
    if isinstance(semester, int):
        num = re.escape(str(semester))
        desc = re.sub(rf"^{num}\s+", "", desc)
        # dash-separated only, so a name like "Schwerpunkt 1" survives even when semester == 1
        desc = re.sub(rf"-\s*{num}$", "", desc)
    # Strip any remaining single digits
    desc = re.sub(r"[_-]\d(?=_|$)", "", desc)
    # Remove duplicated spaces
    desc = desc.replace("  ", " ")
    return desc.strip("-_ ")


def guess_degree(desc, link):
    """Return an estimation whether it's a master or bachelor degree"""
    link = link.lower()
    if "master" in desc.lower() or "m.sc" in desc.lower() or "imes" in desc.lower() or "IST" in desc or "IVG" in desc or "MSE" in desc:
        return "Master"
    if "-m-" in link or "_m_" in link or "_ma_" in link or "-ma-" in link:
        if "studienprofil m" in desc.lower():
            return "Bachelor"
        log.info(f"Assuming 'Master' for '{desc}'. Make sure it's not a wrongly detected Bachelor. URL is {link}.")
        return "Master"
    else:
        return "Bachelor"
