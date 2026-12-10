import os
import re
import json
import urllib.request
from datetime import datetime, timedelta

WRC_URL = 'https://www.motorsport.com/wrc/schedule/2027/'
UA = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'}


def fetch_motorsport_wrc_events():
    try:
        req = urllib.request.Request(WRC_URL, headers=UA)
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
        print(f'Warning: failed to fetch Motorsport.com WRC: {e}')
        return []

# 2027 FIA World Rally Championship (15 rounds)
# (round_num, name, start_date, end_date, location, surface)
WRC_2027_ROUNDS = [
    (1, 'Rallye Monte-Carlo', '2027-01-21', '2027-01-24', 'Monte-Carlo (Monaco / France)', 'Mixed'),
    (2, 'Rally Sweden', '2027-02-18', '2027-02-21', 'Umeå (Sweden)', 'Snow'),
    (3, 'Safari Rally Kenya', '2027-03-18', '2027-03-21', 'Naivasha (Kenya)', 'Gravel'),
    (4, 'Croatia Rally', '2027-04-08', '2027-04-11', 'Zagreb (Croatia)', 'Tarmac'),
    (5, 'Rally Islas Canarias', '2027-05-06', '2027-05-09', 'Gran Canaria (Spain)', 'Tarmac'),
    (6, 'FORUM8 Rally Japan', '2027-06-03', '2027-06-06', '愛知・岐阜 (日本)', 'Tarmac'),
    (7, 'EKO Acropolis Rally Greece', '2027-06-24', '2027-06-27', 'Lamia (Greece)', 'Gravel'),
    (8, "Rally d'Italia (Roma Capitale)", '2027-07-08', '2027-07-11', 'Rome (Italy)', 'Tarmac'),
    (9, 'Delfi Rally Estonia', '2027-07-22', '2027-07-25', 'Tartu (Estonia)', 'Gravel'),
    (10, 'Secto Rally Finland', '2027-07-29', '2027-08-01', 'Jyväskylä (Finland)', 'Gravel'),
    (11, 'Hankook Rally US', '2027-08-26', '2027-08-29', 'United States', 'Gravel'),
    (12, 'Rally Scotland', '2027-09-30', '2027-10-03', 'Scotland (UK)', 'Gravel'),
    (13, 'Rally del Paraguay', '2027-10-21', '2027-10-24', 'Encarnación (Paraguay)', 'Gravel'),
    (14, 'Rally Chile Biobío', '2027-11-04', '2027-11-07', 'Concepción (Chile)', 'Gravel'),
    (15, 'Rally Saudi Arabia', '2027-11-24', '2027-11-27', 'Jeddah (Saudi Arabia)', 'Gravel'),
]


def main():
    events = []
    for rd_num, name, s_str, e_str, loc, surface in WRC_2027_ROUNDS:
        sd = datetime.strptime(s_str, '%Y-%m-%d').date()
        ed = datetime.strptime(e_str, '%Y-%m-%d').date()
        total_days = (ed - sd).days + 1
        ev_group = f'WRC 2027 Rd.{rd_num} {name}'

        for d_idx in range(total_days):
            cur = sd + timedelta(days=d_idx)
            cur_str = cur.strftime('%Y-%m-%d')
            day_tag = f'最終日・{d_idx + 1}日目' if d_idx == total_days - 1 else f'{d_idx + 1}日目'
            events.append({
                'id': f'wrc-2027-r{rd_num}-d{d_idx + 1}',
                'category': 'motorsport',
                'series': 'WRC',
                'season': '2027',
                'eventGroup': ev_group,
                'title': f'WRC {name} ({day_tag})',
                'isAllDay': True,
                'allDayDate': cur_str,
                'autoStartUtc': f'{cur_str}T00:00:00Z',
                'durationRule': 'custom',
                'location': loc,
                'url': WRC_URL,
                'memo': f'{ev_group} / 路面: {surface} / 開催期間: {s_str} 〜 {e_str}',
                'source': 'WRC 2027公式',
            })

    live_events = fetch_motorsport_wrc_events()
    print(f'Fetched {len(live_events)} SportsEvent entries from Motorsport.com WRC')
    out_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'wrc_2027_data.js')
    with open(out_path, 'w', encoding='utf-8') as f:
        f.write('// Auto-generated WRC 2027 (15 rounds) all-day schedule\n')
        f.write('window.WRC_2027_EVENTS = ')
        f.write(json.dumps(events, ensure_ascii=False, indent=2))
        f.write(';\n')
    print(f'Total WRC 2027 events: {len(events)} -> {out_path}')


if __name__ == '__main__':
    main()
