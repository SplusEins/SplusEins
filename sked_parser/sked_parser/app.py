import json
import logging
from datetime import date
from time import sleep

from sked_parser import scraper

log = logging.getLogger("sked_parser")


def write_timetable_json(tables, file_path):
    with open(file_path, "w") as f:
        json.dump(tables, f, indent=2, ensure_ascii=False)
        f.write("\n")


def raise_for_duplicated_ids(dict_to_check):
    """Helper function that prints an error if key `id` of that dict list has duplicated values.
    Also raises if dict key 'id' does not exist."""
    ids = [item["id"] for item in dict_to_check]
    duplicated_ids = {x for x in ids if ids.count(x) > 1}
    if len(duplicated_ids) > 0:
        log.critical(f"Zwei oder mehr Pläne haben die gleiche ID bekommen: {duplicated_ids}")


def deduplicate_ids(dict_to_check):
    """Make IDs unique by appending a counter, because Ostfalia publishes plans whose URLs only
    differ in a part create_id strips away. Sorted by URL so the same input always gives the same IDs."""
    taken = set()
    for item in sorted(dict_to_check, key=lambda x: x["timetablePath"]):
        base = item["id"]
        if base not in taken:
            taken.add(base)
            continue
        counter = 2
        while f"{base}_{counter}" in taken:
            counter += 1
        item["id"] = f"{base}_{counter}"
        taken.add(item["id"])
        log.warning(f"ID '{base}' is already taken, using '{item['id']}' for {item['timetablePath']} instead.")


def remove_duplicated_urls(dict_to_check):
    """Remove all timetables entries that have a duplicated URL/timetablePath. We always just use the first one."""
    unique_urls = []
    for item in dict_to_check:
        if item["timetablePath"] in unique_urls:
            dict_to_check.remove(item)
        else:
            unique_urls.append(item["timetablePath"])


def is_valid_item(table, blacklist):
    """Returns whether a table is allowed in spluseins. Used for filtering some unwanted items (Klausurenpläne)"""
    if table["faculty"] == "Elektrotechnik" and "block" in table["timetablePath"].lower():
        # Blockveranstaltungen (Fakultät E) erstmal raus
        return False
    if table["faculty"] == "Soziale Arbeit" and "fernstudiengang" in table["label"].lower():
        # schlechte formatierung, wird ignoriert
        return False
    for forbidden in blacklist:
        if forbidden.lower() in table["timetablePath"].lower():
            log.info("Skipping timetable with forbidden path: " + table["timetablePath"])
            return False
        if forbidden.lower() in table["label"].lower():
            log.info("Skipping timetable with forbidden label: " + table["label"])
            return False
    return True


def main(config, secrets, out_files):
    term = config.get("current_sem") or scraper.current_term(date.today())
    log.info(f"Semester: {term}")
    tables = []
    for plan in config["plans"]:
        tuples = scraper.get_links(plan["url"], secrets, plan["faculty"])
        if len(tuples) == 0:
            log.warning(f"No plans detected at URL {plan['url']}")
        for label, absolute_path in tuples:
            label = label.replace("\n", " ").replace("\r", " ")  # for logging purposes
            plan_term = scraper.detect_term(label, absolute_path)
            if plan_term and not term.startswith(plan_term):
                log.info(f"Skipping timetable of {plan_term}: {absolute_path}")
                continue
            if "Informatik" in plan["faculty"]:
                sked_path = ""
                faculty_short = "i"
            else:
                sked_path = absolute_path.removeprefix("https://stundenplan.ostfalia.de/")
                faculty_short = scraper.get_faculty_shortcode(label, sked_path)
            degree = scraper.guess_degree(label, sked_path)
            semester = scraper.extract_semester(label, sked_path) or "Sonstige"
            sked_id = scraper.create_id(sked_path, faculty_short, term, semester, label)
            label = scraper.optimize_label(label, plan.get("shorthand_syntax", False), semester)
            plan_type = plan.get("type", "graphical")
            if "alt" in sked_path:
                label += " alt"
            if label == "":
                log.warning(f"Label empty for URL {absolute_path}. Using unqiue ID as label instead.")
                label = sked_id
            tables.append(
                {
                    "timetablePath": absolute_path,
                    "label": label,
                    "faculty": plan["faculty"],
                    "type": plan_type,
                    "id": sked_id,
                    "semester": semester,
                    "degree": degree,
                }
            )
        sleep(1)
    tables = [table for table in tables if is_valid_item(table, set(config.get("timetable_blacklist", [])))]
    # Sort first by faculty, then by master/bachelor, then by semester and last by alphabetical label
    tables = sorted(
        tables,
        key=lambda x: (
            x["faculty"],
            x["degree"],
            str(x["semester"]),
            x["label"],
            x["id"],
        ),
    )
    remove_duplicated_urls(tables)
    deduplicate_ids(tables)
    raise_for_duplicated_ids(tables)
    for out_file in out_files:
        write_timetable_json(tables, out_file)

    log.info(f"Parsed {len(tables)} timetables sucessfully into JSON.")
    return 0
