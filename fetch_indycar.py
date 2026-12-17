import os
import urllib.request
import re
import json
import html as htmllib
from datetime import datetime, timedelta, timezone

UA = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
}


def et_to_utc(year, month, day, hour, minute):
    # US Eastern DST: 2nd Sunday of March 02:00 -> 1st Sunday of November 02:00
    mar1 = datetime(year, 3, 1)
    dst_start = mar1 + timedelta(days=(6 - mar1.weekday()) % 7 + 7, hours=2)
    nov1 = datetime(year, 11, 1)
    dst_end = nov1 + timedelta(days=(6 - nov1.weekday()) % 7, hours=2)
    dt = datetime(year, month, day, hour, minute)
    offset_hrs = -4 if dst_start <= dt < dst_end else -5
    return dt.replace(tzinfo=timezone(timedelta(hours=offset_hrs))).astimezone(timezone.utc)

MONTH_MAP = {
    'Jan': 1, 'Feb': 2, 'Mar': 3, 'Apr': 4, 'May': 5, 'Jun': 6,
    'Jul': 7, 'Aug': 8, 'Sep': 9, 'Oct': 10, 'Nov': 11, 'Dec': 12,
    'January': 1, 'February': 2, 'March': 3, 'April': 4, 'June': 6,
    'July': 7, 'August': 8, 'September': 9, 'October': 10, 'November': 11, 'December': 12,
}


def fetch(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=20).read().decode('utf-8', 'ignore')


def clean_network_name(alt_text):
    s = alt_text.strip()
    s = re.sub(r'\s*Logo$', '', s, flags=re.I).strip()
    if s.lower() == 'fox':
        return 'FOX'
    return s


def parse_et_time(time_str):
    # e.g. "1:30PM ET" or "12:00PM ET"
    m = re.search(r'(\d{1,2}):(\d{2})\s*(AM|PM)', time_str, re.I)
    if not m:
        return None
    hr = int(m.group(1))
    mn = int(m.group(2))
    ampm = m.group(3).upper()
    if ampm == 'PM' and hr != 12:
        hr += 12
    elif ampm == 'AM' and hr == 12:
        hr = 0
    return hr, mn


def parse_month_day(md_str):
    # e.g. "Feb 27" or "Mar 7" or "May 24"
    m = re.search(r'([A-Za-z]+)\s+(\d{1,2})', md_str)
    if not m:
        return None
    mon = MONTH_MAP.get(m.group(1))
    day = int(m.group(2))
    if not mon:
        return None
    return mon, day


def fetch_2026_templates():
    h26 = fetch('https://www.indycar.com/Schedule?year=2026')
    links = []
    for m in re.finditer(r'href="(/Schedule/2026/[^"]+)"', h26):
        if m.group(1) not in links:
            links.append(m.group(1))

    templates = {}  # slug -> list of (day_offset_from_race, et_h, et_m, session_label, rule, broadcast)
    for lnk in links:
        slug = lnk.split('/')[-1]
        try:
            page = fetch(f'https://www.indycar.com{lnk}')
        except Exception as e:
            print('WARN 2026 fetch failed:', slug, e)
            continue

        idx = page.find('class="schedule-table"')
        if idx == -1:
            continue
        tbl_html = page[idx:idx + 40000]
        # Stop at next major section if any
        end_idx = tbl_html.find('</section>')
        if end_idx != -1:
            tbl_html = tbl_html[:end_idx]

        # Split by <h3>Date</h3>
        tokens = re.split(r'(<h3[^>]*>.*?</h3>)', tbl_html, flags=re.S)
        cur_date = None
        sessions = []
        for tok in tokens:
            hm = re.match(r'<h3[^>]*>(.*?)</h3>', tok, re.S)
            if hm:
                d_txt = htmllib.unescape(re.sub(r'<[^>]+>', '', hm.group(1))).strip()
                md = parse_month_day(d_txt)
                if md:
                    cur_date = datetime(2026, md[0], md[1]).date()
                continue
            if not cur_date:
                continue

            for entry in tok.split('class="schedule-entry"')[1:]:
                t_m = re.search(r'class="schedule-time"[^>]*>(.*?)</div>', entry, re.S)
                d_m = re.search(r'class="schedule-description"[^>]*>(.*?)</div>', entry, re.S)
                if not t_m or not d_m:
                    continue
                desc = htmllib.unescape(re.sub(r'<[^>]+>', '', d_m.group(1))).strip()
                if 'NTT INDYCAR SERIES' not in desc:
                    continue
                sess_name = desc.replace('NTT INDYCAR SERIES -', '').strip()
                # Keep Practice, Qualifications/Qualifying, Race (skip Warmup/High Line/Pit Stop/etc unless Race)
                low = sess_name.lower()
                if 'warmup' in low or 'warm-up' in low or 'high line' in low or 'pit stop' in low or 'carb day' in low:
                    continue
                if 'practice' in low:
                    rule = 'indy_fp'
                elif 'qualif' in low or 'fast six' in low or 'fast twelve' in low or 'top 12' in low:
                    rule = 'indy_quali'
                elif 'race' in low or '500' in low:
                    rule = 'indy_race'
                else:
                    continue

                hm_et = parse_et_time(t_m.group(1))
                if not hm_et:
                    continue

                nets = []
                for nm in re.finditer(r'class="schedule-network"[^>]*>.*?alt="([^"]+)"', entry, re.S):
                    cn = clean_network_name(nm.group(1))
                    if cn and cn not in nets:
                        nets.append(cn)
                bc_str = ', '.join(nets) if nets else 'FOX'

                sessions.append((cur_date, hm_et[0], hm_et[1], sess_name, rule, bc_str))

        if not sessions:
            continue
        # Find race day (last 'indy_race' or last session date)
        race_dates = [s[0] for s in sessions if s[4] == 'indy_race']
        race_date = race_dates[-1] if race_dates else sessions[-1][0]
        tpl = []
        for s_date, hr, mn, s_name, rule, bc in sessions:
            day_off = (s_date - race_date).days
            tpl.append((day_off, hr, mn, s_name, rule, bc))
        templates[slug] = tpl
        print(f'2026 template {slug}: {len(tpl)} sessions')
    return templates


def fetch_2027_races():
    h27 = fetch('https://www.indycar.com/Schedule?year=2027')
    cards = h27.split('class="event-card ')
    races = []
    seen_slugs = set()
    for c in cards[1:]:
        lnk_m = re.search(r'href="(/Schedule/2027/([^"]+))"', c)
        dt_m = re.search(r'class="event-card-header-date"[^>]*>(.*?)</div>', c, re.S)
        title_m = re.search(r'class="event-card-title"[^>]*>(.*?)</h3>', c, re.S)
        loc_m = re.search(r'class="event-card-track-location"[^>]*>(.*?)</div>', c, re.S)
        if not lnk_m or not dt_m or not title_m or not loc_m:
            continue
        slug = lnk_m.group(2)
        if slug in seen_slugs:
            continue
        seen_slugs.add(slug)

        md = parse_month_day(htmllib.unescape(dt_m.group(1)).strip())
        if not md:
            continue
        race_date = datetime(2027, md[0], md[1]).date()
        title = htmllib.unescape(re.sub(r'<[^>]+>', '', title_m.group(1))).strip()
        loc = htmllib.unescape(re.sub(r'<[^>]+>', '', loc_m.group(1))).strip()
        nets = []
        for nm in re.finditer(r'class="event-card-header-network"[^>]*>(.*?)</div>', c, re.S):
            for alt_m in re.finditer(r'alt="([^"]+)"', nm.group(1)):
                cn = clean_network_name(alt_m.group(1))
                if cn and cn not in nets:
                    nets.append(cn)
        bc = ', '.join(nets) if nets else 'FOX'

        time_m = re.search(r'(\d{1,2}:\d{2}\s*(?:AM|PM)\s*ET)', c, re.I)
        race_time = parse_et_time(time_m.group(1)) if time_m else None

        races.append({
            'slug': slug,
            'url': f'https://www.indycar.com{lnk_m.group(1)}',
            'race_date': race_date,
            'race_time': race_time,
            'title': title,
            'location': loc,
            'broadcast': bc,
        })
    return races


def main():
    tpls = fetch_2026_templates()
    races_2027 = fetch_2027_races()
    print(f'2027 races found: {len(races_2027)}')

    # Fallback mappings for 2027 new tracks
    FALLBACK_SLUG = {
        'Kansas': 'WWTR',
        'Barcelona': 'Barber',
    }

    events = []
    for rd_idx, r in enumerate(races_2027, 1):
        slug = r['slug']
        tpl = tpls.get(slug) or tpls.get(FALLBACK_SLUG.get(slug, ''), [])
        if not tpl:
            # Generic fallback
            tpl = [
                (-2, 15, 0, 'Practice 1', 'indy_fp', 'FS2, FOX One'),
                (-1, 11, 0, 'Practice 2', 'indy_fp', 'FS1, FOX One'),
                (-1, 14, 30, 'Qualifications', 'indy_quali', 'FS1, FOX One'),
                (0, 12, 30, 'Race', 'indy_race', r['broadcast']),
            ]

        short_name = slug.replace('-', ' ')
        ev_group = f'IndyCar 2027 Rd.{rd_idx} {short_name}'
        r_date = r['race_date']

        for s_idx, (day_off, hr, mn, s_name, rule, bc) in enumerate(tpl):
            d = r_date + timedelta(days=day_off)
            is_official_race_time = (rule == 'indy_race' and r.get('race_time') is not None and day_off == 0)
            use_hr, use_mn = r['race_time'] if is_official_race_time else (hr, mn)
            dt_utc = et_to_utc(d.year, d.month, d.day, use_hr, use_mn)
            is_indy500_race = (slug == 'Indianapolis-500' and rule == 'indy_race')
            final_rule = 'indy_500' if is_indy500_race else rule
            final_bc = r['broadcast'] if rule == 'indy_race' else bc
            time_note = '2027年公式時刻' if is_official_race_time else '2026年スケジュール参考時刻'
            src_label = 'IndyCar 2027公式' if is_official_race_time else 'IndyCar 2027予想（2026参考）'

            events.append({
                'id': f'indy-2027-r{rd_idx}-{slug.lower()}-{s_idx}',
                'category': 'motorsport',
                'series': 'IndyCar',
                'season': '2027',
                'eventGroup': ev_group,
                'title': f'IndyCar {s_name} ({short_name})',
                'isAllDay': False,
                'autoStartUtc': dt_utc.strftime('%Y-%m-%dT%H:%M:%SZ'),
                'durationRule': final_rule,
                'location': r['location'],
                'url': r['url'],
                'memo': f'放送局: {final_bc}\n{r["title"]} / {time_note}',
                'source': src_label,
            })

    out_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'indycar_2027_data.js')
    with open(out_path, 'w', encoding='utf-8') as f:
        f.write('// Auto-generated IndyCar 2027 schedule (based on 2026 sessions & broadcasts)\n')
        f.write('window.INDYCAR_2027_EVENTS = ')
        f.write(json.dumps(events, ensure_ascii=False, indent=2))
        f.write(';\n')
    print(f'Total IndyCar 2027 events: {len(events)} -> {out_path}')


if __name__ == '__main__':
    main()
