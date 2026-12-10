import os
import urllib.request
import json
from datetime import datetime, timezone, timedelta

JST = timezone(timedelta(hours=9))

def fetch_json(url):
    req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
    with urllib.request.urlopen(req, timeout=15) as resp:
        return json.loads(resp.read().decode('utf-8'))

def extract_broadcasts(comp):
    names = []
    for b in comp.get('broadcasts', []):
        for n in b.get('names', []):
            if n and n not in names:
                names.append(n)
    if not names:
        for gb in comp.get('geoBroadcasts', []):
            n = gb.get('media', {}).get('shortName')
            if n and n not in names:
                names.append(n)
    return ', '.join(names) if names else '未定'

def parse_events(data, season_year, season_type, week_label):
    items = []
    for ev in data.get('events', []):
        comp = ev['competitions'][0]
        competitors = comp.get('competitors', [])
        home = next((c for c in competitors if c.get('homeAway') == 'home'), None)
        away = next((c for c in competitors if c.get('homeAway') == 'away'), None)
        if not home or not away:
            continue

        away_name = away['team'].get('shortDisplayName') or away['team'].get('abbreviation', 'AWAY')
        home_name = home['team'].get('shortDisplayName') or home['team'].get('abbreviation', 'HOME')
        title = f"{away_name} vs {home_name}"
        if season_type == 3:
            title = f"{week_label}: {title}"

        date_iso = ev.get('date', '')
        if not date_iso:
            continue
        dt_utc = datetime.fromisoformat(date_iso.replace('Z', '+00:00'))
        dt_jst = dt_utc.astimezone(JST)

        # 2026カレンダー年（または2026シーズン全体）を対象にする
        # 2025シーズンのうち2026年1月〜2月開催分 + 2026シーズン全試合
        if season_year == 2025 and dt_utc.year != 2026:
            continue

        status_short = comp.get('status', {}).get('type', {}).get('shortDetail', '')
        time_valid = comp.get('timeValid', True)
        is_tbd = (not time_valid) or (status_short == 'TBD') or date_iso.endswith('T05:00Z') or date_iso.endswith('T05:00:00Z')

        venue = comp.get('venue', {})
        venue_name = venue.get('fullName', '')
        city = venue.get('address', {}).get('city', '')
        location = f"{venue_name} ({city})" if venue_name and city else (venue_name or city)

        broadcast = extract_broadcasts(comp)
        memo = f"放送局: {broadcast}"
        if is_tbd:
            memo += "\n※開始時刻未定 (TBD)"

        event_group = f"NFL {season_year} {week_label}"
        espn_link = ''
        for lnk in ev.get('links', []):
            if 'gamecast' in lnk.get('rel', []) or 'summary' in lnk.get('rel', []):
                espn_link = lnk.get('href', '')
                break

        item = {
            'id': f"espn-nfl-{ev['id']}",
            'category': 'football',
            'series': 'NFL',
            'season': str(season_year),
            'eventGroup': event_group,
            'title': title,
            'isAllDay': bool(is_tbd),
            'allDayDate': dt_jst.strftime('%Y-%m-%d') if is_tbd else None,
            'autoStartUtc': dt_utc.strftime('%Y-%m-%dT%H:%M:%SZ'),
            'durationRule': 'nfl_regular',
            'location': location,
            'url': espn_link,
            'memo': memo,
            'source': 'ESPN NFL'
        }
        if not item['allDayDate']:
            del item['allDayDate']
        items.append(item)
    return items

def main():
    seen_ids = set()
    all_items = []

    def add_items(lst):
        for it in lst:
            if it['id'] not in seen_ids:
                seen_ids.add(it['id'])
                all_items.append(it)

    # 1. 2025シーズンのうち2026年1月〜2月開催分（Week 18 + プレーオフ）
    print("Fetching 2025 season (Jan-Feb 2026 games)...")
    try:
        d = fetch_json('https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard?dates=2025&seasontype=2&week=18')
        add_items(parse_events(d, 2025, 2, 'Week 18'))
    except Exception as e:
        print("Warn 2025 w18:", e)

    po_labels = {1: 'Wild Card', 2: 'Divisional', 3: 'Conference', 5: 'Super Bowl'}
    for w in [1, 2, 3, 5]:
        try:
            d = fetch_json(f'https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard?dates=2025&seasontype=3&week={w}')
            add_items(parse_events(d, 2025, 3, po_labels.get(w, f'Playoff W{w}')))
        except Exception as e:
            print(f"Warn 2025 po w{w}:", e)

    # 2. 2026シーズン（プレシーズン HOF, W1-W3）
    print("Fetching 2026 Preseason...")
    pre_labels = {1: 'HOF', 2: 'Preseason W1', 3: 'Preseason W2', 4: 'Preseason W3'}
    for w in range(1, 5):
        try:
            d = fetch_json(f'https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard?dates=2026&seasontype=1&week={w}')
            add_items(parse_events(d, 2026, 1, pre_labels.get(w, f'Preseason W{w}')))
        except Exception as e:
            print(f"Warn 2026 pre w{w}:", e)

    # 3. 2026シーズン（レギュラーシーズン Week 1-18）
    print("Fetching 2026 Regular Season (Week 1-18)...")
    for w in range(1, 19):
        try:
            d = fetch_json(f'https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard?dates=2026&seasontype=2&week={w}')
            add_items(parse_events(d, 2026, 2, f'Week {w}'))
        except Exception as e:
            print(f"Warn 2026 reg w{w}:", e)

    # 4. 2026シーズン ポストシーズン（予定があれば）
    for w in [1, 2, 3, 5]:
        try:
            d = fetch_json(f'https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard?dates=2026&seasontype=3&week={w}')
            add_items(parse_events(d, 2026, 3, po_labels.get(w, f'Playoff W{w}')))
        except Exception:
            pass

    all_items.sort(key=lambda x: x['autoStartUtc'])
    out_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'nfl_2026_data.js')
    with open(out_path, 'w', encoding='utf-8') as f:
        f.write('// Auto-generated from ESPN NFL Scoreboard API\n')
        f.write('window.NFL_2026_EVENTS = ')
        json.dump(all_items, f, ensure_ascii=False, indent=2)
        f.write(';\n')

    print(f"Done! Saved {len(all_items)} NFL events to {out_path}")

if __name__ == '__main__':
    main()
