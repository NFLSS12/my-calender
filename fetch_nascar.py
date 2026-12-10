import os
import urllib.request
import json
from datetime import datetime, timedelta, timezone

UA = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'}


def et_to_utc_str(year, month, day, hour, minute):
    mar1 = datetime(year, 3, 1)
    dst_start = mar1 + timedelta(days=(6 - mar1.weekday()) % 7 + 7, hours=2)
    nov1 = datetime(year, 11, 1)
    dst_end = nov1 + timedelta(days=(6 - nov1.weekday()) % 7, hours=2)
    dt = datetime(year, month, day, hour, minute)
    offset_hrs = -4 if dst_start <= dt < dst_end else -5
    return dt.replace(tzinfo=timezone(timedelta(hours=offset_hrs))).astimezone(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')


def fetch_json(yr):
    url = f'https://cf.nascar.com/cacher/{yr}/1/race_list_basic.json'
    return json.loads(urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=20).read().decode('utf-8'))


def main():
    d26 = fetch_json(2026)
    d27 = fetch_json(2027)

    # Build lookup from 2026 by track_id (ordered list of (hour, min, tv, race_name))
    by_track = {}
    clash_time = (18, 0, 'FS2')
    duel_times = [(19, 0, 'FS1'), (20, 45, 'FS1')]
    daytona500_time = (14, 30, 'FOX')
    allstar_time = (20, 0, 'FS1')

    for r in d26:
        rd = r.get('race_date') or ''
        if 'T' not in rd:
            continue
        hm_part = rd.split('T')[1].split(':')
        hr, mn = int(hm_part[0]), int(hm_part[1])
        tv = (r.get('television_broadcaster') or '').strip()
        nm = (r.get('race_name') or '').strip()
        tid = r.get('track_id')
        if 'Clash' in nm:
            clash_time = (hr, mn, tv or 'FS2')
        elif 'Duel' in nm:
            pass
        elif 'DAYTONA 500' in nm.upper():
            daytona500_time = (hr, mn, tv or 'FOX')
        elif 'All-Star' in nm and 'Open' not in nm:
            allstar_time = (hr, mn, tv or 'FS1')
        else:
            by_track.setdefault(tid, []).append((hr, mn, tv, nm))

    track_use_idx = {}
    all_events = []

    for yr, data in [(2026, d26), (2027, d27)]:
        track_use_idx.clear()
        duel_idx = 0
        for idx, r in enumerate(data, 1):
            race_id = r.get('race_id') or idx
            nm = (r.get('race_name') or 'NASCAR Cup Race').strip()
            track = (r.get('track_name') or '').strip()
            rd = r.get('race_date') or ''
            if 'T' not in rd:
                continue
            date_part, time_part = rd.split('T')
            y, m, d = map(int, date_part.split('-'))
            hr, mn = map(int, time_part.split(':')[:2])
            tv = (r.get('television_broadcaster') or '').strip()
            is_est = False

            if hr == 0 and mn == 0:
                is_est = True
                tid = r.get('track_id')
                low = nm.lower()
                if 'clash' in low:
                    hr, mn, tv_ref = clash_time
                    tv = tv or tv_ref
                elif 'duel' in low:
                    hr, mn, tv_ref = duel_times[min(duel_idx, len(duel_times) - 1)]
                    duel_idx += 1
                    tv = tv or tv_ref
                elif 'daytona 500' in low:
                    hr, mn, tv_ref = daytona500_time
                    tv = tv or tv_ref
                elif 'all-star open' in low:
                    hr, mn, tv_ref = (17, 30, 'FS1')
                    tv = tv or tv_ref
                elif 'all-star' in low:
                    hr, mn, tv_ref = allstar_time
                    tv = tv or tv_ref
                else:
                    lst = by_track.get(tid, [])
                    u_i = track_use_idx.get(tid, 0)
                    track_use_idx[tid] = u_i + 1
                    if lst:
                        hr, mn, tv_ref, _ = lst[min(u_i, len(lst) - 1)]
                        tv = tv or tv_ref
                    else:
                        hr, mn = 15, 0

            utc_str = et_to_utc_str(y, m, d, hr, mn)
            memo_parts = []
            if tv:
                memo_parts.append(f'放送局: {tv}')
            memo_parts.append(f'{track} ({r.get("scheduled_laps") or "-"}周 / {r.get("scheduled_distance") or "-"}マイル)')
            if is_est:
                memo_parts.append('※2026年スケジュール参考時刻')

            all_events.append({
                'id': f'nascar-{yr}-{race_id}-{idx}',
                'category': 'motorsport',
                'series': 'NASCAR',
                'season': str(yr),
                'eventGroup': f'NASCAR {yr} Cup Series',
                'title': f'NASCAR {nm}',
                'isAllDay': False,
                'autoStartUtc': utc_str,
                'durationRule': 'nascar_race',
                'location': track,
                'url': f'https://www.nascar.com/nascar-cup-series/{yr}/schedule/',
                'memo': '\n'.join(memo_parts),
                'source': f'NASCAR公式 ({yr}{"予想" if is_est else ""})',
            })

    out_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'nascar_2026_2027_data.js')
    with open(out_path, 'w', encoding='utf-8') as f:
        f.write('// Auto-generated NASCAR Cup Series 2026 & 2027 Race schedules\n')
        f.write('window.NASCAR_2026_2027_EVENTS = ')
        f.write(json.dumps(all_events, ensure_ascii=False, indent=2))
        f.write(';\n')
    print(f'Total NASCAR events (2026+2027): {len(all_events)} -> {out_path}')


if __name__ == '__main__':
    main()
