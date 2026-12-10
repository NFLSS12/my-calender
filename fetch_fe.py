import json
from datetime import datetime, timedelta, timezone

CALENDAR_URL = 'https://www.fiaformulae.com/en/calendar'

# 2026年 formulaecal.com/ja (UTC基準) の各都市タイムテーブルパターン
# 1レース制: [(day_offset_from_race, utc_h, utc_m, code, label, rule), ...]
# 2レース制: Day1基準のオフセットで FP1, FP2, Q1, R1, FP3, Q2, R2
CITY_TIMETABLES = {
    'Mexico City': [
        (-1, 22, 0, 'fp1', 'フリー走行1 (FP1)', 'fe_fp'),
        (0, 13, 30, 'fp2', 'フリー走行2 (FP2)', 'fe_fp'),
        (0, 15, 40, 'q', '予選', 'fe_quali'),
        (0, 20, 5, 'r', '決勝レース', 'fe_race'),
    ],
    'Austin': [
        (-1, 22, 0, 'fp1', 'フリー走行1 (FP1)', 'fe_fp'),
        (0, 13, 30, 'fp2', 'フリー走行2 (FP2)', 'fe_fp'),
        (0, 15, 40, 'q', '予選', 'fe_quali'),
        (0, 20, 5, 'r', '決勝レース', 'fe_race'),
    ],
    'Miami': [
        (-1, 22, 0, 'fp1', 'フリー走行1 (FP1)', 'fe_fp'),
        (0, 12, 30, 'fp2', 'フリー走行2 (FP2)', 'fe_fp'),
        (0, 14, 40, 'q', '予選', 'fe_quali'),
        (0, 19, 5, 'r', '決勝レース', 'fe_race'),
    ],
    'Sao Paulo': [
        (-1, 20, 0, 'fp1', 'フリー走行1 (FP1)', 'fe_fp'),
        (0, 10, 10, 'fp2', 'フリー走行2 (FP2)', 'fe_fp'),
        (0, 12, 40, 'q', '予選', 'fe_quali'),
        (0, 17, 5, 'r', '決勝レース', 'fe_race'),
    ],
    'Sanya': [
        (-1, 9, 30, 'fp1', 'フリー走行1 (FP1)', 'fe_fp'),
        (0, 1, 30, 'fp2', 'フリー走行2 (FP2)', 'fe_fp'),
        (0, 3, 40, 'q', '予選', 'fe_quali'),
        (0, 8, 5, 'r', '決勝レース', 'fe_race'),
    ],
    'Jeddah': [
        (-1, 17, 0, 'fp1', 'フリー走行1 (FP1)', 'fe_fp'),
        (0, 10, 30, 'fp2', 'フリー走行2 (FP2)', 'fe_fp'),
        (0, 12, 40, 'q1', '予選 (R06)', 'fe_quali'),
        (0, 17, 5, 'r1', '決勝レース (R06)', 'fe_race'),
        (1, 10, 30, 'fp3', 'フリー走行3 (FP3)', 'fe_fp'),
        (1, 12, 40, 'q2', '予選 (R07)', 'fe_quali'),
        (1, 17, 5, 'r2', '決勝レース (R07)', 'fe_race'),
    ],
    'Monaco': [
        (0, 6, 30, 'fp1', 'フリー走行1 (FP1)', 'fe_fp'),
        (0, 8, 10, 'fp2', 'フリー走行2 (FP2)', 'fe_fp'),
        (0, 9, 40, 'q1', '予選 (R08)', 'fe_quali'),
        (0, 14, 5, 'r1', '決勝レース (R08)', 'fe_race'),
        (1, 7, 30, 'fp3', 'フリー走行3 (FP3)', 'fe_fp'),
        (1, 9, 40, 'q2', '予選 (R09)', 'fe_quali'),
        (1, 14, 5, 'r2', '決勝レース (R09)', 'fe_race'),
    ],
    'Berlin': [
        (-1, 15, 0, 'fp1', 'フリー走行1 (FP1)', 'fe_fp'),
        (0, 8, 30, 'fp2', 'フリー走行2 (FP2)', 'fe_fp'),
        (0, 10, 40, 'q1', '予選 (R10)', 'fe_quali'),
        (0, 15, 5, 'r1', '決勝レース (R10)', 'fe_race'),
        (1, 8, 30, 'fp3', 'フリー走行3 (FP3)', 'fe_fp'),
        (1, 10, 40, 'q2', '予選 (R11)', 'fe_quali'),
        (1, 15, 5, 'r2', '決勝レース (R11)', 'fe_race'),
    ],
    'Brands Hatch': [
        (-1, 16, 0, 'fp1', 'フリー走行1 (FP1)', 'fe_fp'),
        (0, 8, 30, 'fp2', 'フリー走行2 (FP2)', 'fe_fp'),
        (0, 10, 40, 'q1', '予選 (R12)', 'fe_quali'),
        (0, 15, 5, 'r1', '決勝レース (R12)', 'fe_race'),
        (1, 8, 30, 'fp3', 'フリー走行3 (FP3)', 'fe_fp'),
        (1, 10, 40, 'q2', '予選 (R13)', 'fe_quali'),
        (1, 15, 5, 'r2', '決勝レース (R13)', 'fe_race'),
    ],
    'Zandvoort': [
        (-1, 15, 0, 'fp1', 'フリー走行1 (FP1)', 'fe_fp'),
        (0, 8, 30, 'fp2', 'フリー走行2 (FP2)', 'fe_fp'),
        (0, 10, 40, 'q1', '予選 (R14)', 'fe_quali'),
        (0, 15, 5, 'r1', '決勝レース (R14)', 'fe_race'),
        (1, 8, 30, 'fp3', 'フリー走行3 (FP3)', 'fe_fp'),
        (1, 10, 40, 'q2', '予選 (R15)', 'fe_quali'),
        (1, 15, 5, 'r2', '決勝レース (R15)', 'fe_race'),
    ],
    'Madrid': [
        (-1, 15, 30, 'fp1', 'フリー走行1 (FP1)', 'fe_fp'),
        (0, 7, 30, 'fp2', 'フリー走行2 (FP2)', 'fe_fp'),
        (0, 9, 40, 'q1', '予選 (R16)', 'fe_quali'),
        (0, 14, 5, 'r1', '決勝レース (R16)', 'fe_race'),
        (1, 7, 30, 'fp3', 'フリー走行3 (FP3)', 'fe_fp'),
        (1, 9, 40, 'q2', '予選 (R17)', 'fe_quali'),
        (1, 14, 5, 'r2', '決勝レース (R17)', 'fe_race'),
    ],
    'Shanghai': [
        (-1, 9, 0, 'fp1', 'フリー走行1 (FP1)', 'fe_fp'),
        (-1, 23, 0, 'fp2', 'フリー走行2 (FP2)', 'fe_fp'),
        (0, 1, 0, 'q1', '予選 (R18)', 'fe_quali'),
        (0, 5, 5, 'r1', '決勝レース (R18)', 'fe_race'),
        (0, 23, 0, 'fp3', 'フリー走行3 (FP3)', 'fe_fp'),
        (1, 1, 0, 'q2', '予選 (R19)', 'fe_quali'),
        (1, 5, 5, 'r2', '決勝レース (R19)', 'fe_race'),
    ],
    'Tokyo': [
        (-1, 11, 15, 'fp1', 'フリー走行1 (FP1)', 'fe_fp'),
        (0, 5, 30, 'fp2', 'フリー走行2 (FP2)', 'fe_fp'),
        (0, 7, 40, 'q1', '予選 (R20)', 'fe_quali'),
        (0, 12, 5, 'r1', '決勝レース (R20)', 'fe_race'),
        (1, 5, 30, 'fp3', 'フリー走行3 (FP3)', 'fe_fp'),
        (1, 7, 40, 'q2', '予選 (R21)', 'fe_quali'),
        (1, 12, 5, 'r2', '決勝レース (R21)', 'fe_race'),
    ],
}

# 2027年 Formula E (Season 13) 全21ラウンド (fiaformulae.com/en/calendar より)
FE_2027_WEEKEND = [
    ('2027-01-16', 'Mexico City', 'R01', 'Mexico City (Mexico)', 1),
    ('2027-02-06', 'Austin', 'R02', 'Austin (USA)', 1),
    ('2027-02-20', 'Miami', 'R03', 'Miami (USA)', 1),
    ('2027-03-13', 'Sao Paulo', 'R04', 'São Paulo (Brazil)', 1),
    ('2027-04-03', 'Sanya', 'R05', 'Sanya (China)', 1),
    ('2027-04-16', 'Jeddah', 'R06-07', 'Jeddah (Saudi Arabia)', 2),
    ('2027-05-01', 'Monaco', 'R08-09', 'Monaco', 2),
    ('2027-05-08', 'Berlin', 'R10-11', 'Berlin (Germany)', 2),
    ('2027-05-29', 'Brands Hatch', 'R12-13', 'Brands Hatch (UK)', 2),
    ('2027-06-18', 'Zandvoort', 'R14-15', 'Zandvoort (Netherlands)', 2),
    ('2027-06-26', 'Madrid', 'R16-17', 'Madrid (Spain)', 2),
    ('2027-07-10', 'Shanghai', 'R18-19', 'Shanghai (China)', 2),
    ('2027-07-24', 'Tokyo', 'R20-21', 'Tokyo (Japan)', 2),
]


def main():
    events = []
    for day1_str, key, rd_label, loc, num_races in FE_2027_WEEKEND:
        day1 = datetime.strptime(day1_str, '%Y-%m-%d').date()
        city_short = key
        ev_group = f'Formula E 2027 {rd_label} {city_short}'
        tpl = CITY_TIMETABLES[key]
        slug = key.lower().replace(' ', '-')

        for day_off, hr, mn, code, label, rule in tpl:
            dt = datetime(day1.year, day1.month, day1.day, hr, mn, tzinfo=timezone.utc) + timedelta(days=day_off)
            events.append({
                'id': f'fe-2027-{slug}-{code}',
                'category': 'motorsport',
                'series': 'Formula E',
                'season': '2027',
                'eventGroup': ev_group,
                'title': f'Formula E {label} ({city_short})',
                'isAllDay': False,
                'autoStartUtc': dt.strftime('%Y-%m-%dT%H:%M:%SZ'),
                'durationRule': rule,
                'location': loc,
                'url': CALENDAR_URL,
                'memo': f'{ev_group} / {"ダブルヘッダー(2戦)" if num_races == 2 else "シングル(1戦)"} / formulaecal.com 2026年参考時刻',
                'source': 'Formula E 2027予想（2026参考）',
            })

    out_path = r'c:\antigravity create\my-calendar-pwa\formulae_2027_data.js'
    with open(out_path, 'w', encoding='utf-8') as f:
        f.write('// Auto-generated Formula E 2027 (Season 13) schedule\n')
        f.write('window.FORMULAE_2027_EVENTS = ')
        f.write(json.dumps(events, ensure_ascii=False, indent=2))
        f.write(';\n')
    print(f'Total Formula E 2027 events: {len(events)} -> {out_path}')


if __name__ == '__main__':
    main()
