import os
import urllib.request
import json
import time
from datetime import datetime, timezone, timedelta

JST = timezone(timedelta(hours=9))

def fetch_json(url):
    req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
    with urllib.request.urlopen(req, timeout=20) as resp:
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

def parse_events(data, season_year, week_label):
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
        away_rank = away.get('curatedRank', {}).get('current', 99)
        home_rank = home.get('curatedRank', {}).get('current', 99)
        is_top25 = (1 <= away_rank <= 25) or (1 <= home_rank <= 25)
        away_disp = f"#{away_rank} {away_name}" if 1 <= away_rank <= 25 else away_name
        home_disp = f"#{home_rank} {home_name}" if 1 <= home_rank <= 25 else home_name
        title = f"{away_disp} vs {home_disp}"

        date_iso = ev.get('date', '')
        if not date_iso:
            continue
        dt_utc = datetime.fromisoformat(date_iso.replace('Z', '+00:00'))
        dt_jst = dt_utc.astimezone(JST)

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
        note_headline = ''
        for nt in comp.get('notes', []):
            if nt.get('headline'):
                note_headline = nt['headline']
                break

        if week_label == 'Bowls & CFP' and note_headline:
            short_bowl = note_headline.split(' Presented by ')[0].strip()
            short_bowl = short_bowl.replace('College Football Playoff ', 'CFP ')
            short_bowl = short_bowl.replace('Quarterfinal at the ', 'QF - ')
            short_bowl = short_bowl.replace('Semifinal at the ', 'SF - ')
            short_bowl = short_bowl.replace('First Round Game', '1st Round')
            title = f"{short_bowl}: {title}"

        memo_parts = [f"放送局: {broadcast}"]
        if note_headline:
            memo_parts.append(note_headline)
        if is_tbd:
            memo_parts.append("※開始時刻未定 (TBD)")
        memo = '\n'.join(memo_parts)

        event_group = f"NCAA {season_year} {week_label}"
        espn_link = ''
        for lnk in ev.get('links', []):
            if 'gamecast' in lnk.get('rel', []) or 'summary' in lnk.get('rel', []):
                espn_link = lnk.get('href', '')
                break

        item = {
            'id': f"espn-ncaa-{ev['id']}",
            'category': 'football',
            'series': 'NCAA',
            'season': str(season_year),
            'isTop25': bool(is_top25),
            'isBowl': week_label == 'Bowls & CFP',
            'eventGroup': event_group,
            'title': title,
            'isAllDay': bool(is_tbd),
            'allDayDate': dt_jst.strftime('%Y-%m-%d') if is_tbd else None,
            'autoStartUtc': dt_utc.strftime('%Y-%m-%dT%H:%M:%SZ'),
            'durationRule': 'nfl_regular',
            'location': location,
            'url': espn_link,
            'memo': memo,
            'source': 'ESPN NCAA'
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

    # 1. 2025シーズンのうち2026年1月開催分 (Bowls / CFP)
    print("Fetching 2025 NCAA Postseason (Jan 2026)...")
    try:
        d = fetch_json('https://site.api.espn.com/apis/site/v2/sports/football/college-football/scoreboard?dates=2025&seasontype=3&week=1&groups=80&limit=200')
        add_items(parse_events(d, 2025, 'Bowls & CFP'))
    except Exception as e:
        print("Warn 2025 post:", e)

    # 2. 2026レギュラーシーズン (Week 1-16)
    print("Fetching 2026 NCAA Regular Season (Week 1-16)...")
    for w in range(1, 17):
        try:
            d = fetch_json(f'https://site.api.espn.com/apis/site/v2/sports/football/college-football/scoreboard?dates=2026&seasontype=2&week={w}&groups=80&limit=200')
            if d.get('events'):
                add_items(parse_events(d, 2026, f'Week {w}'))
            time.sleep(0.15)
        except Exception as e:
            print(f"Warn 2026 reg w{w}:", e)

    # 3. 2026ポストシーズン (Bowls & CFP)
    print("Fetching 2026 NCAA Postseason (Bowls & CFP)...")
    try:
        d = fetch_json('https://site.api.espn.com/apis/site/v2/sports/football/college-football/scoreboard?dates=2026&seasontype=3&week=1&groups=80&limit=200')
        if d.get('events'):
            add_items(parse_events(d, 2026, 'Bowls & CFP'))
    except Exception as e:
        print("Warn 2026 post:", e)

    all_items.sort(key=lambda x: x['autoStartUtc'])
    out_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'ncaa_2026_data.js')
    with open(out_path, 'w', encoding='utf-8') as f:
        f.write('// Auto-generated from ESPN NCAA College Football API\n')
        f.write('window.NCAA_2026_EVENTS = ')
        json.dump(all_items, f, ensure_ascii=False, indent=2)
        f.write(';\n')

    print(f"Done! Saved {len(all_items)} NCAA events to {out_path}")

if __name__ == '__main__':
    main()
