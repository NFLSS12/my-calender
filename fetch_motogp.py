import os
import urllib.request
import json
from datetime import datetime, timezone

UA = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
}

TARGET_CLASSES = {'MotoGP', 'Moto2', 'Moto3'}
TARGET_KINDS = {'PRACTICE', 'QUALIFYING', 'RACE'}

SESSION_LABEL = {
    'FP1': 'FP1',
    'FP2': 'FP2',
    'PR': 'Practice',
    'Q1': 'Q1',
    'Q2': 'Q2',
    'QP': '予選',
    'SPR': 'スプリント',
    'RAC': '決勝 Race',
    'RAC1': '決勝 Race 1',
    'RAC2': '決勝 Race 2',
}


def parse_iso_utc(s):
    if not s:
        return None
    # e.g. 2026-02-27T10:45:00+0700 or +07:00 or Z
    s = s.strip()
    if s.endswith('Z'):
        s = s[:-1] + '+00:00'
    elif len(s) >= 5 and s[-5] in ('+', '-') and s[-3] != ':':
        s = s[:-2] + ':' + s[-2:]
    return datetime.fromisoformat(s).astimezone(timezone.utc)


def format_gp_title(gp):
    name = (gp.get('name') or '').strip()
    # Clean uppercase GP names nicely
    words = name.split()
    pretty = ' '.join(w if w in ('GP', 'TT', 'US', 'UK', 'PT') else w.capitalize() for w in words)
    return pretty or gp.get('shortname') or 'MotoGP'


def main():
    all_events = []
    seen_ids = set()

    for yr in [2026, 2027]:
        url = f'https://api.motogp.pulselive.com/motogp/v1/events?seasonYear={yr}'
        print(f'Fetching MotoGP {yr}...')
        data = json.loads(
            urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=25)
            .read()
            .decode('utf-8')
        )
        gps = [e for e in data if e.get('kind') == 'GP' and e.get('show_in_calendar')]
        gps.sort(key=lambda e: e.get('date_start') or '')

        yr_count = 0
        for gp in gps:
            gp_id = gp.get('id', '')
            short = (gp.get('shortname') or 'GP').strip()
            gp_pretty = format_gp_title(gp)
            event_group = f'MotoGP {yr} {short} ({gp_pretty})'
            circuit = gp.get('circuit') or {}
            circuit_name = circuit.get('name') or ''
            place = gp.get('place') or circuit.get('city') or ''
            location = f'{circuit_name} ({place})' if circuit_name and place else (circuit_name or place)
            ev_url = f'https://www.motogp.com/ja/calendar/{yr}/event/{short.lower()}/{gp_id}'

            bcs = [
                b for b in (gp.get('broadcasts') or [])
                if b.get('type') == 'SESSION'
                and b.get('kind') in TARGET_KINDS
                and ((b.get('category') or {}).get('name') in TARGET_CLASSES)
            ]

            if bcs:
                bcs.sort(key=lambda b: b.get('date_start') or '')
                for idx, b in enumerate(bcs):
                    cls_name = (b.get('category') or {}).get('name') or 'MotoGP'
                    s_short = (b.get('shortname') or '').strip()
                    kind = b.get('kind')
                    sd = parse_iso_utc(b.get('date_start'))
                    if not sd:
                        continue

                    if kind == 'RACE' and s_short == 'SPR':
                        rule = 'motogp_sprint'
                    elif kind == 'RACE':
                        rule = 'motogp_race'
                    else:
                        rule = 'motogp_session'

                    s_label = SESSION_LABEL.get(s_short, b.get('name') or s_short or kind)
                    eid = f'motogp-{yr}-{short.lower()}-{cls_name.lower()}-{s_short.lower() or idx}'
                    if eid in seen_ids:
                        eid = f'{eid}-{idx}'
                    seen_ids.add(eid)

                    all_events.append({
                        'id': eid,
                        'category': 'motorsport',
                        'series': 'MotoGP',
                        'motogpClass': cls_name,
                        'season': str(yr),
                        'eventGroup': event_group,
                        'title': f'{cls_name} {s_label} ({short})',
                        'isAllDay': False,
                        'autoStartUtc': sd.strftime('%Y-%m-%dT%H:%M:%SZ'),
                        'durationRule': rule,
                        'location': location,
                        'url': ev_url,
                        'memo': f'{gp_pretty} / {cls_name} - {b.get("name", s_label)}',
                        'source': 'MotoGP公式'
                    })
                    yr_count += 1
            else:
                # 2027 etc. before detailed timetable is published
                sd_end = parse_iso_utc(gp.get('date_end')) or parse_iso_utc(gp.get('date_start'))
                if not sd_end:
                    continue
                eid = f'motogp-{yr}-{short.lower()}-main'
                if eid in seen_ids:
                    continue
                seen_ids.add(eid)
                all_events.append({
                    'id': eid,
                    'category': 'motorsport',
                    'series': 'MotoGP',
                    'motogpClass': 'MotoGP',
                    'season': str(yr),
                    'eventGroup': event_group,
                    'title': f'MotoGP {short} 決勝予定 ({gp_pretty})',
                    'isAllDay': True,
                    'allDayDate': sd_end.strftime('%Y-%m-%d'),
                    'autoStartUtc': sd_end.strftime('%Y-%m-%dT%H:%M:%SZ'),
                    'durationRule': 'motogp_race',
                    'location': location,
                    'url': ev_url,
                    'memo': f'開催期間: {(gp.get("date_start") or "")[:10]} 〜 {(gp.get("date_end") or "")[:10]}（詳細タイムテーブル発表前）',
                    'source': 'MotoGP公式'
                })
                yr_count += 1

        print(f'MotoGP {yr}: {yr_count} events')

    out_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'motogp_2026_2027_data.js')
    with open(out_path, 'w', encoding='utf-8') as f:
        f.write('// Auto-generated from MotoGP Official Calendar API (2026 & 2027)\n')
        f.write('window.MOTOGP_2026_2027_EVENTS = ')
        f.write(json.dumps(all_events, ensure_ascii=False, indent=2))
        f.write(';\n')
    print(f'Total MotoGP events written: {len(all_events)} -> {out_path}')


if __name__ == '__main__':
    main()
