import os
import urllib.request
import re
import json
import time
from datetime import datetime, timezone

UA = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'}

SESSION_JP = {
    'Practice 1': 'FP1',
    'Practice 2': 'FP2',
    'Practice 3': 'FP3',
    'Sprint Qualifying': 'スプリント予選',
    'Sprint Shootout': 'スプリント予選',
    'Sprint': 'スプリント',
    'Qualifying': '予選',
    'Race': '決勝'
}

def fetch(url):
    req = urllib.request.Request(url, headers=UA)
    return urllib.request.urlopen(req, timeout=20).read().decode('utf-8', 'ignore')

def slug_to_gp_name(slug):
    special = {
        'united-states': 'United States GP',
        'great-britain': 'British GP',
        'emiliaromagna': 'Emilia Romagna GP',
        'las-vegas': 'Las Vegas GP',
        'saudi-arabia': 'Saudi Arabian GP',
        'united-arab-emirates': 'Abu Dhabi GP',
        'abu-dhabi': 'Abu Dhabi GP',
        'mexico': 'Mexico City GP',
        'brazil': 'São Paulo GP',
        'pre-season-testing': 'Pre-Season Testing'
    }
    if slug in special:
        return special[slug]
    words = [w.capitalize() for w in slug.split('-')]
    return f"{' '.join(words)} GP"

def parse_iso_utc(s):
    if not s:
        return None
    s_clean = s.replace('.000Z', 'Z').replace('Z', '+00:00')
    return datetime.fromisoformat(s_clean).astimezone(timezone.utc)

def main():
    all_events = []
    seen_ids = set()

    for yr in [2026, 2027]:
        print(f"Fetching F1 {yr} index...")
        index_html = fetch(f'https://www.formula1.com/en/racing/{yr}')
        links = sorted(set(re.findall(rf'/en/racing/{yr}/[a-z0-9-]+', index_html)))
        # Keep chronological order as they appear on the index page
        ordered_links = []
        for m in re.finditer(rf'/en/racing/{yr}/[a-z0-9-]+', index_html):
            lnk = m.group(0)
            if lnk not in ordered_links:
                ordered_links.append(lnk)

        print(f"Found {len(ordered_links)} F1 {yr} events")
        for path in ordered_links:
            slug = path.split('/')[-1]
            if slug in ('all', 'schedule'):
                continue
            gp_url = f'https://www.formula1.com{path}'
            try:
                html = fetch(gp_url)
                lds = re.findall(r'<script type="application/ld\+json"[^>]*>(.*?)</script>', html, re.S)
                if not lds:
                    continue
                ld = json.loads(lds[0])
                gp_short = slug_to_gp_name(slug)
                event_group = f"F1 {yr} {gp_short}"
                loc_obj = ld.get('location', {})
                location = loc_obj.get('address') or loc_obj.get('name') or ''
                subs = ld.get('subEvent', [])

                if not subs:
                    sd = parse_iso_utc(ld.get('startDate'))
                    if sd:
                        eid = f"f1-{yr}-{slug}-main"
                        if eid not in seen_ids:
                            seen_ids.add(eid)
                            all_events.append({
                                'id': eid,
                                'category': 'motorsport',
                                'series': 'F1',
                                'season': str(yr),
                                'eventGroup': event_group,
                                'title': f"F1 {gp_short}",
                                'isAllDay': True,
                                'allDayDate': sd.strftime('%Y-%m-%d'),
                                'autoStartUtc': sd.strftime('%Y-%m-%dT%H:%M:%SZ'),
                                'durationRule': 'f1_race',
                                'location': location,
                                'url': gp_url,
                                'memo': ld.get('name', ''),
                                'source': 'Formula1.com'
                            })
                    continue

                for idx, sub in enumerate(subs):
                    raw_name = sub.get('name', '')
                    session_part = raw_name.split(' - ')[0].strip() if ' - ' in raw_name else raw_name
                    jp_label = SESSION_JP.get(session_part, session_part)
                    sd = parse_iso_utc(sub.get('startDate'))
                    ed = parse_iso_utc(sub.get('endDate'))
                    if not sd:
                        continue

                    if 'Practice' in session_part:
                        d_rule = 'f1_fp'
                    elif 'Qualifying' in session_part or session_part == 'Sprint':
                        d_rule = 'f1_quali'
                    else:
                        d_rule = 'f1_race'

                    dur_min = None
                    if ed and ed > sd:
                        dur_min = int((ed - sd).total_seconds() // 60)

                    eid = f"f1-{yr}-{slug}-{idx}"
                    if eid in seen_ids:
                        continue
                    seen_ids.add(eid)

                    item = {
                        'id': eid,
                        'category': 'motorsport',
                        'series': 'F1',
                        'season': str(yr),
                        'eventGroup': event_group,
                        'title': f"F1 {gp_short} · {jp_label}",
                        'isAllDay': False,
                        'autoStartUtc': sd.strftime('%Y-%m-%dT%H:%M:%SZ'),
                        'durationRule': d_rule,
                        'location': location,
                        'url': gp_url,
                        'memo': ld.get('name', ''),
                        'source': 'Formula1.com'
                    }
                    if dur_min and dur_min >= 15 and d_rule == 'f1_race' and dur_min != 120:
                        item['durationMinutes'] = dur_min
                    all_events.append(item)
                time.sleep(0.12)
            except Exception as e:
                print(f"Warn {gp_url}: {e}")

    all_events.sort(key=lambda x: x['autoStartUtc'])
    out_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'f1_2026_2027_data.js')
    with open(out_path, 'w', encoding='utf-8') as f:
        f.write('// Auto-generated from Formula1.com\n')
        f.write('window.F1_2026_2027_EVENTS = ')
        json.dump(all_events, f, ensure_ascii=False, indent=2)
        f.write(';\n')

    print(f"Done! Saved {len(all_events)} F1 sessions to {out_path}")

if __name__ == '__main__':
    main()
