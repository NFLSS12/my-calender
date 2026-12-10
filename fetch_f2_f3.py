import os
import urllib.request
import re
import json
from datetime import datetime, timedelta, timezone

UA = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
}


def fetch(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=20).read().decode('utf-8', 'ignore')


def parse_iso_utc(s):
    if not s:
        return None
    s = s.strip().replace('.000Z', 'Z')
    if s.endswith('Z'):
        s = s[:-1] + '+00:00'
    return datetime.fromisoformat(s).astimezone(timezone.utc)


def fetch_2026_timetables(series, base_url):
    idx_html = fetch(f'{base_url}/en/racing/2026')
    links = sorted(set(re.findall(r'/en/racing/2026/[a-z0-9-]+', idx_html)))
    templates = {}  # slug -> list of (session_type, day_offset_from_sunday, utc_hour, utc_min, rule)
    events_2026 = []

    for lnk in links:
        slug = lnk.split('/')[-1]
        h = fetch(f'{base_url}{lnk}')
        lds = re.findall(r'<script type="application/ld\+json"[^>]*>(.*?)</script>', h, re.S)
        if not lds:
            continue
        ld = json.loads(lds[0])
        loc = (ld.get('location') or {}).get('address') or (ld.get('location') or {}).get('name') or slug.capitalize()
        gp_name = ld.get('name') or slug.capitalize()
        subs = ld.get('subEvent', [])
        if not subs:
            continue

        # Normalize sessions: Practice, Qualifying (first if split), Sprint Race, Feature Race
        parsed_subs = []
        seen_q = False
        race_list = []
        for s in subs:
            raw_name = s.get('name', '').split(' - ')[0].strip()
            sd = parse_iso_utc(s.get('startDate'))
            ed = parse_iso_utc(s.get('endDate'))
            if not sd:
                continue
            if raw_name == 'Practice':
                parsed_subs.append(('FP', 'フリー走行', sd, 'f2_f3_fp'))
            elif raw_name == 'Qualifying':
                if not seen_q:
                    seen_q = True
                    parsed_subs.append(('Qualifying', '予選', sd, 'f2_f3_quali'))
            elif raw_name == 'Race':
                race_list.append((sd, ed))

        race_list.sort(key=lambda x: x[0])
        if len(race_list) >= 2:
            # Usually Sprint is second-to-last (Saturday), Feature is last (Sunday)
            parsed_subs.append(('Sprint', 'スプリントレース', race_list[-2][0], 'f2_f3_sprint'))
            parsed_subs.append(('Feature', '決勝 (Feature)', race_list[-1][0], 'f2_f3_feature'))
        elif len(race_list) == 1:
            parsed_subs.append(('Feature', '決勝 (Feature)', race_list[0][0], 'f2_f3_feature'))

        parsed_subs.sort(key=lambda x: x[2])
        sunday_date = parsed_subs[-1][2].date()
        # Ensure sunday_date is actually the Sunday (if Melbourne UTC Sunday is 00:25Z, that's Sunday UTC)
        tpl = []
        ev_group = f'{series} 2026 {slug.replace("-", " ").title()}'
        for code, jp_label, sd, rule in parsed_subs:
            day_offset = (sd.date() - sunday_date).days
            tpl.append((code, jp_label, day_offset, sd.hour, sd.minute, rule))
            events_2026.append({
                'id': f'{series.lower()}-2026-{slug}-{code.lower()}',
                'category': 'motorsport',
                'series': series,
                'season': '2026',
                'eventGroup': ev_group,
                'title': f'{series} {jp_label} ({slug.replace("-", " ").title()})',
                'isAllDay': False,
                'autoStartUtc': sd.strftime('%Y-%m-%dT%H:%M:%SZ'),
                'durationRule': rule,
                'location': loc,
                'url': f'{base_url}{lnk}',
                'memo': f'{gp_name} / {series} {jp_label}',
                'source': f'{series}公式',
            })
        templates[slug] = (loc, tpl)

    return templates, events_2026


# Fallback UTC templates (relative to Sunday race day) for circuits not in 2026
# Standard Europe/Middle-East UTC+3 (Bahrain, Jeddah, Istanbul) & Americas UTC-6 (Mexico)
FALLBACK_TEMPLATES = {
    'F2': {
        'sakhir': ('Sakhir, Bahrain', [
            ('FP', 'フリー走行', -2, 9, 5, 'f2_f3_fp'),
            ('Qualifying', '予選', -2, 13, 55, 'f2_f3_quali'),
            ('Sprint', 'スプリントレース', -1, 14, 15, 'f2_f3_sprint'),
            ('Feature', '決勝 (Feature)', 0, 11, 25, 'f2_f3_feature'),
        ]),
        'jeddah': ('Jeddah, Saudi Arabia', [
            ('FP', 'フリー走行', -2, 11, 55, 'f2_f3_fp'),
            ('Qualifying', '予選', -2, 15, 0, 'f2_f3_quali'),
            ('Sprint', 'スプリントレース', -1, 15, 15, 'f2_f3_sprint'),
            ('Feature', '決勝 (Feature)', 0, 13, 25, 'f2_f3_feature'),
        ]),
        'istanbul': ('Istanbul, Türkiye', [
            ('FP', 'フリー走行', -2, 8, 5, 'f2_f3_fp'),
            ('Qualifying', '予選', -2, 12, 55, 'f2_f3_quali'),
            ('Sprint', 'スプリントレース', -1, 11, 15, 'f2_f3_sprint'),
            ('Feature', '決勝 (Feature)', 0, 8, 25, 'f2_f3_feature'),
        ]),
        'mexico-city': ('Mexico City, Mexico', [
            ('FP', 'フリー走行', -2, 16, 0, 'f2_f3_fp'),
            ('Qualifying', '予選', -2, 20, 0, 'f2_f3_quali'),
            ('Sprint', 'スプリントレース', -1, 19, 15, 'f2_f3_sprint'),
            ('Feature', '決勝 (Feature)', 0, 17, 15, 'f2_f3_feature'),
        ]),
    },
    'F3': {
        'sakhir': ('Sakhir, Bahrain', [
            ('FP', 'フリー走行', -2, 7, 55, 'f2_f3_fp'),
            ('Qualifying', '予選', -2, 13, 0, 'f2_f3_quali'),
            ('Sprint', 'スプリントレース', -1, 10, 15, 'f2_f3_sprint'),
            ('Feature', '決勝 (Feature)', 0, 8, 55, 'f2_f3_feature'),
        ]),
        'jeddah': ('Jeddah, Saudi Arabia', [
            ('FP', 'フリー走行', -2, 10, 5, 'f2_f3_fp'),
            ('Qualifying', '予選', -2, 13, 30, 'f2_f3_quali'),
            ('Sprint', 'スプリントレース', -1, 11, 15, 'f2_f3_sprint'),
            ('Feature', '決勝 (Feature)', 0, 10, 0, 'f2_f3_feature'),
        ]),
        'montreal': ('Montréal, Canada', [
            ('FP', 'フリー走行', -2, 12, 55, 'f2_f3_fp'),
            ('Qualifying', '予選', -2, 16, 55, 'f2_f3_quali'),
            ('Sprint', 'スプリントレース', -1, 14, 15, 'f2_f3_sprint'),
            ('Feature', '決勝 (Feature)', 0, 12, 45, 'f2_f3_feature'),
        ]),
        'istanbul': ('Istanbul, Türkiye', [
            ('FP', 'フリー走行', -2, 6, 55, 'f2_f3_fp'),
            ('Qualifying', '予選', -2, 12, 0, 'f2_f3_quali'),
            ('Sprint', 'スプリントレース', -1, 7, 5, 'f2_f3_sprint'),
            ('Feature', '決勝 (Feature)', 0, 5, 40, 'f2_f3_feature'),
        ]),
    }
}

# Official 2027 calendars from FIA F2 & F3 announcement articles (Sunday race date, slug, display name)
F2_2027_CALENDAR = [
    ('2027-03-14', 'sakhir', 'Sakhir (Bahrain)'),
    ('2027-03-21', 'jeddah', 'Jeddah (Saudi Arabia)'),
    ('2027-04-04', 'melbourne', 'Melbourne (Australia)'),
    ('2027-05-23', 'montreal', 'Montréal (Canada)'),
    ('2027-06-06', 'monte-carlo', 'Monaco'),
    ('2027-07-04', 'silverstone', 'Silverstone (UK)'),
    ('2027-07-11', 'spielberg', 'Spielberg (Austria)'),
    ('2027-09-05', 'monza', 'Monza (Italy)'),
    ('2027-09-12', 'madrid', 'Madrid (Spain)'),
    ('2027-09-26', 'baku', 'Baku (Azerbaijan)'),
    ('2027-10-03', 'istanbul', 'Istanbul (Türkiye)'),
    ('2027-10-31', 'mexico-city', 'Mexico City (Mexico)'),
    ('2027-12-05', 'lusail', 'Lusail (Qatar)'),
    ('2027-12-12', 'yas-marina', 'Yas Island (Abu Dhabi)'),
]

F3_2027_CALENDAR = [
    ('2027-03-14', 'sakhir', 'Sakhir (Bahrain)'),
    ('2027-03-21', 'jeddah', 'Jeddah (Saudi Arabia)'),
    ('2027-04-04', 'melbourne', 'Melbourne (Australia)'),
    ('2027-05-23', 'montreal', 'Montréal (Canada)'),
    ('2027-06-06', 'monte-carlo', 'Monaco'),
    ('2027-07-04', 'silverstone', 'Silverstone (UK)'),
    ('2027-07-11', 'spielberg', 'Spielberg (Austria)'),
    ('2027-09-05', 'monza', 'Monza (Italy)'),
    ('2027-09-12', 'madrid', 'Madrid (Spain)'),
    ('2027-10-03', 'istanbul', 'Istanbul (Türkiye)'),
]


def build_2027_events(series, cal, templates_2026, article_url):
    events = []
    for rd_idx, (sun_str, slug, disp_name) in enumerate(cal, 1):
        sun_date = datetime.strptime(sun_str, '%Y-%m-%d').date()
        if slug in templates_2026:
            loc, tpl = templates_2026[slug]
            ref_note = '2026年公式タイムテーブルを基準にした予想時刻'
        else:
            loc, tpl = FALLBACK_TEMPLATES[series][slug]
            ref_note = 'F1併催標準タイムテーブルを基準にした予想時刻'

        ev_group = f'{series} 2027 Rd.{rd_idx} {disp_name}'
        for code, jp_label, day_off, hr, mn, rule in tpl:
            dt = datetime(
                sun_date.year, sun_date.month, sun_date.day, hr, mn, tzinfo=timezone.utc
            ) + timedelta(days=day_off)
            events.append({
                'id': f'{series.lower()}-2027-r{rd_idx}-{slug}-{code.lower()}',
                'category': 'motorsport',
                'series': series,
                'season': '2027',
                'eventGroup': ev_group,
                'title': f'{series} {jp_label} ({disp_name.split(" ")[0]})',
                'isAllDay': False,
                'autoStartUtc': dt.strftime('%Y-%m-%dT%H:%M:%SZ'),
                'durationRule': rule,
                'location': loc,
                'url': article_url,
                'memo': f'{ev_group} / {ref_note}',
                'source': f'{series} 2027予想（2026参考）',
            })
    return events


def main():
    f2_tpl, f2_2026 = fetch_2026_timetables('F2', 'https://www.fiaformula2.com')
    f3_tpl, f3_2026 = fetch_2026_timetables('F3', 'https://www.fiaformula3.com')

    f2_2027 = build_2027_events(
        'F2',
        F2_2027_CALENDAR,
        f2_tpl,
        'https://www.fiaformula2.com/en/latest/article/fia-formula-2-championship-announce-2027-season-calendar.4wnKwYRPord5JXNqtqUefN',
    )
    f3_2027 = build_2027_events(
        'F3',
        F3_2027_CALENDAR,
        f3_tpl,
        'https://www.fiaformula3.com/en/latest/article/fia-formula-3-unveils-2027-calendar.2byRPUZdMVH5gh7ida48qF',
    )

    all_events = f2_2026 + f3_2026 + f2_2027 + f3_2027
    out_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'f2_f3_2026_2027_data.js')
    with open(out_path, 'w', encoding='utf-8') as f:
        f.write('// Auto-generated FIA F2 & F3 2026 (actual) & 2027 (estimated from 2026) schedules\n')
        f.write('window.F2_F3_2026_2027_EVENTS = ')
        f.write(json.dumps(all_events, ensure_ascii=False, indent=2))
        f.write(';\n')

    print(f'F2 2026: {len(f2_2026)}, F3 2026: {len(f3_2026)}, F2 2027: {len(f2_2027)}, F3 2027: {len(f3_2027)}, Total: {len(all_events)}')


if __name__ == '__main__':
    main()
