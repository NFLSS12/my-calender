import os
import re
import json
import urllib.request
from datetime import datetime, timedelta, timezone

IMSA_URL = 'https://www.motorsport.com/imsa/schedule/2027/'
UA = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'}


def fetch_motorsport_imsa_events():
    try:
        req = urllib.request.Request(IMSA_URL, headers=UA)
        html = urllib.request.urlopen(req, timeout=15).read().decode('utf-8', 'ignore')
        found = []
        for m in re.findall(r'<script[^>]*application/ld\+json[^>]*>(.*?)</script>', html, re.S):
            if 'SportsEvent' not in m:
                continue
            data = json.loads(m)
            graph = data.get('@graph', data if isinstance(data, list) else [data])
            for item in graph:
                if isinstance(item, dict) and item.get('@type') == 'SportsEvent':
                    found.append(item)
        return found
    except Exception as e:
        print(f'Warning: failed to fetch Motorsport.com IMSA: {e}')
        return []


def et_to_utc_str(year, month, day, hour, minute):
    mar1 = datetime(year, 3, 1)
    dst_start = mar1 + timedelta(days=(6 - mar1.weekday()) % 7 + 7, hours=2)
    nov1 = datetime(year, 11, 1)
    dst_end = nov1 + timedelta(days=(6 - nov1.weekday()) % 7, hours=2)
    dt = datetime(year, month, day, hour, minute)
    offset_hrs = -4 if dst_start <= dt < dst_end else -5
    return dt.replace(tzinfo=timezone(timedelta(hours=offset_hrs))).astimezone(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')


# 2027 IMSA WeatherTech SportsCar Championship
# sessions: (date_str, code, label, is_all_day, et_hm_or_none, duration_rule)
IMSA_2027_ROUNDS = [
    (
        0,
        'Roar Before the Rolex 24',
        'IMSA 2027 Roar Before the Rolex 24 (公式テスト)',
        'Daytona International Speedway (Daytona Beach, FL)',
        [
            ('2027-01-22', 'test1', '公式テスト Day1', True, None, 'imsa_fp'),
            ('2027-01-23', 'test2', '公式テスト Day2', True, None, 'imsa_fp'),
            ('2027-01-24', 'test3', '公式テスト Day3', True, None, 'imsa_fp'),
        ],
    ),
    (
        1,
        'Rolex 24 At Daytona',
        'IMSA 2027 Rd.1 Rolex 24 At Daytona',
        'Daytona International Speedway (Daytona Beach, FL)',
        [
            ('2027-01-28', 'fp1', 'FP1 / 予選 (時間未定)', True, None, 'imsa_fp'),
            ('2027-01-29', 'fp2', 'FP2 / ナイトプラクティス (時間未定)', True, None, 'imsa_fp'),
            ('2027-01-30', 'race', '決勝 Rolex 24 At Daytona (24時間)', False, (13, 30), 'imsa_24h'),
        ],
    ),
    (
        2,
        '12 Hours of Sebring',
        'IMSA 2027 Rd.2 12 Hours of Sebring',
        'Sebring International Raceway (Sebring, FL)',
        [
            ('2027-03-18', 'fp', 'フリー走行 (時間未定)', True, None, 'imsa_fp'),
            ('2027-03-19', 'quali', '予選 (時間未定)', True, None, 'imsa_quali'),
            ('2027-03-20', 'race', '決勝 12 Hours of Sebring (時間未定)', True, None, 'imsa_12h'),
        ],
    ),
    (
        3,
        'Long Beach',
        'IMSA 2027 Rd.3 Long Beach',
        'Long Beach Street Circuit (Long Beach, CA)',
        [
            ('2027-04-16', 'fp-quali', 'フリー走行・予選 (時間未定)', True, None, 'imsa_quali'),
            ('2027-04-17', 'race', '決勝 Long Beach 100分 (時間未定)', True, None, 'imsa_sprint'),
        ],
    ),
    (
        4,
        'Laguna Seca',
        'IMSA 2027 Rd.4 Laguna Seca',
        'WeatherTech Raceway Laguna Seca (Monterey, CA)',
        [
            ('2027-04-30', 'fp', 'フリー走行 (時間未定)', True, None, 'imsa_fp'),
            ('2027-05-01', 'quali', '予選 (時間未定)', True, None, 'imsa_quali'),
            ('2027-05-02', 'race', '決勝 Laguna Seca (時間未定)', True, None, 'imsa_sprint'),
        ],
    ),
    (
        5,
        'Detroit',
        'IMSA 2027 Rd.5 Detroit',
        'Detroit Street Circuit (Detroit, MI)',
        [
            ('2027-06-04', 'fp-quali', 'フリー走行・予選 (時間未定)', True, None, 'imsa_quali'),
            ('2027-06-05', 'race', '決勝 Detroit 100分 (時間未定)', True, None, 'imsa_sprint'),
        ],
    ),
    (
        6,
        'Mid-Ohio',
        'IMSA 2027 Rd.6 Mid-Ohio',
        'Mid-Ohio Sports Car Course (Lexington, OH)',
        [
            ('2027-06-11', 'fp', 'フリー走行 (時間未定)', True, None, 'imsa_fp'),
            ('2027-06-12', 'quali', '予選 (時間未定)', True, None, 'imsa_quali'),
            ('2027-06-13', 'race', '決勝 Mid-Ohio (時間未定)', True, None, 'imsa_sprint'),
        ],
    ),
    (
        7,
        '6 Hours of The Glen',
        'IMSA 2027 Rd.7 Six Hours of The Glen',
        'Watkins Glen International (Watkins Glen, NY)',
        [
            ('2027-06-25', 'fp', 'フリー走行 (時間未定)', True, None, 'imsa_fp'),
            ('2027-06-26', 'quali', '予選 (時間未定)', True, None, 'imsa_quali'),
            ('2027-06-27', 'race', '決勝 6 Hours of The Glen (時間未定)', True, None, 'imsa_6h'),
        ],
    ),
    (
        8,
        'CTMP (Mosport)',
        'IMSA 2027 Rd.8 Canadian Tire Motorsport Park',
        'Canadian Tire Motorsport Park (Bowmanville, ON)',
        [
            ('2027-07-09', 'fp', 'フリー走行 (時間未定)', True, None, 'imsa_fp'),
            ('2027-07-10', 'quali', '予選 (時間未定)', True, None, 'imsa_quali'),
            ('2027-07-11', 'race', '決勝 CTMP (時間未定)', True, None, 'imsa_sprint'),
        ],
    ),
    (
        9,
        'Road America',
        'IMSA 2027 Rd.9 Road America',
        'Road America (Elkhart Lake, WI)',
        [
            ('2027-07-30', 'fp', 'フリー走行 (時間未定)', True, None, 'imsa_fp'),
            ('2027-07-31', 'quali', '予選 (時間未定)', True, None, 'imsa_quali'),
            ('2027-08-01', 'race', '決勝 Road America (時間未定)', True, None, 'imsa_sprint'),
        ],
    ),
    (
        10,
        'VIR',
        'IMSA 2027 Rd.10 VIR',
        'Virginia International Raceway (Alton, VA)',
        [
            ('2027-08-20', 'fp', 'フリー走行 (時間未定)', True, None, 'imsa_fp'),
            ('2027-08-21', 'quali', '予選 (時間未定)', True, None, 'imsa_quali'),
            ('2027-08-22', 'race', '決勝 VIR (時間未定)', True, None, 'imsa_sprint'),
        ],
    ),
    (
        11,
        'Indianapolis',
        'IMSA 2027 Rd.11 Indianapolis',
        'Indianapolis Motor Speedway (Indianapolis, IN)',
        [
            ('2027-09-17', 'fp', 'フリー走行 (時間未定)', True, None, 'imsa_fp'),
            ('2027-09-18', 'quali', '予選 (時間未定)', True, None, 'imsa_quali'),
            ('2027-09-19', 'race', '決勝 Indianapolis (時間未定)', True, None, 'imsa_6h'),
        ],
    ),
    (
        12,
        'Lime Rock Park',
        'IMSA 2027 Rd.12 Lime Rock Park',
        'Lime Rock Park (Lakeville, CT)',
        [
            ('2027-09-23', 'fp', 'フリー走行 (時間未定)', True, None, 'imsa_fp'),
            ('2027-09-24', 'quali', '予選 (時間未定)', True, None, 'imsa_quali'),
            ('2027-09-25', 'race', '決勝 Lime Rock Park (時間未定)', True, None, 'imsa_sprint'),
        ],
    ),
    (
        13,
        'Petit Le Mans',
        'IMSA 2027 Rd.13 Motul Petit Le Mans',
        'Michelin Raceway Road Atlanta (Braselton, GA)',
        [
            ('2027-10-07', 'fp', 'フリー走行 (時間未定)', True, None, 'imsa_fp'),
            ('2027-10-08', 'quali', '予選 (時間未定)', True, None, 'imsa_quali'),
            ('2027-10-09', 'race', '決勝 Petit Le Mans 10時間 (時間未定)', True, None, 'imsa_10h'),
        ],
    ),
]


def main():
    events = []
    for rd_num, short_name, ev_group, loc, sessions in IMSA_2027_ROUNDS:
        for date_str, code, label, is_all_day, et_hm, rule in sessions:
            y, m, d = map(int, date_str.split('-'))
            if is_all_day:
                ev = {
                    'id': f'imsa-2027-r{rd_num}-{code}',
                    'category': 'motorsport',
                    'series': 'IMSA',
                    'season': '2027',
                    'eventGroup': ev_group,
                    'title': f'IMSA {label} ({short_name})',
                    'isAllDay': True,
                    'allDayDate': date_str,
                    'autoStartUtc': f'{date_str}T05:00:00Z',
                    'durationRule': rule,
                    'location': loc,
                    'url': IMSA_URL,
                    'memo': f'{ev_group} / 開始時刻発表前（終日仮登録）',
                    'source': 'IMSA 2027公式予定',
                }
            else:
                ev = {
                    'id': f'imsa-2027-r{rd_num}-{code}',
                    'category': 'motorsport',
                    'series': 'IMSA',
                    'season': '2027',
                    'eventGroup': ev_group,
                    'title': f'IMSA {label}',
                    'isAllDay': False,
                    'autoStartUtc': et_to_utc_str(y, m, d, et_hm[0], et_hm[1]),
                    'durationRule': rule,
                    'location': loc,
                    'url': IMSA_URL,
                    'memo': f'{ev_group} / 放送局: NBC, Peacock, IMSA YouTube',
                    'source': 'IMSA 2027公式',
                }
            events.append(ev)

    live_events = fetch_motorsport_imsa_events()
    print(f'Fetched {len(live_events)} SportsEvent entries from Motorsport.com IMSA')
    out_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'imsa_2027_data.js')
    with open(out_path, 'w', encoding='utf-8') as f:
        f.write('// Auto-generated IMSA WeatherTech SportsCar Championship 2027 schedule\n')
        f.write('window.IMSA_2027_EVENTS = ')
        f.write(json.dumps(events, ensure_ascii=False, indent=2))
        f.write(';\n')
    print(f'Total IMSA 2027 events: {len(events)} -> {out_path}')


if __name__ == '__main__':
    main()
