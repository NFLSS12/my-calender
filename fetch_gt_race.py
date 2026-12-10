import json
from datetime import datetime, timedelta

# 2027 GT World Challenge Europe (from gt-world-challenge-europe.com/calendar & ICS feeds)
# (code, name, cup_type, start_date, end_date, location, url)
GTWC_2027_EVENTS = [
    ('test1', 'Season Prologue (Paul Ricard)', 'Test Day', '2027-04-13', '2027-04-14', 'Circuit Paul Ricard (France)', 'https://www.gt-world-challenge-europe.com/event/268/official-test-days'),
    ('r1', 'Rd.1 Circuit Paul Ricard', 'Endurance Cup', '2027-04-15', '2027-04-18', 'Circuit Paul Ricard (France)', 'https://www.gt-world-challenge-europe.com/event/259/circuit-paul-ricard'),
    ('r2', 'Rd.2 Brands Hatch', 'Sprint Cup', '2027-05-01', '2027-05-02', 'Brands Hatch (Great Britain)', 'https://www.gt-world-challenge-europe.com/event/260/brands-hatch'),
    ('r3', 'Rd.3 Imola', 'Endurance Cup', '2027-05-21', '2027-05-23', 'Imola (Italy)', 'https://www.gt-world-challenge-europe.com/event/266/imola'),
    ('test2', '24 Hours of Spa Prologue', 'Test Day', '2027-06-15', '2027-06-16', 'Circuit de Spa-Francorchamps (Belgium)', 'https://www.gt-world-challenge-europe.com/event/269/crowdstrike-24-hours-of-spa--test-days'),
    ('r4', 'Rd.4 CrowdStrike 24 Hours of Spa', 'Endurance Cup', '2027-06-24', '2027-06-27', 'Circuit de Spa-Francorchamps (Belgium)', 'https://www.gt-world-challenge-europe.com/event/258/crowdstrike-24-hours-of-spa'),
    ('r5', 'Rd.5 Misano', 'Sprint Cup', '2027-07-16', '2027-07-18', 'Misano (Italy)', 'https://www.gt-world-challenge-europe.com/event/261/misano'),
    ('r6', 'Rd.6 Magny-Cours', 'Sprint Cup', '2027-07-30', '2027-08-01', 'Magny-Cours (France)', 'https://www.gt-world-challenge-europe.com/event/262/magny-cours'),
    ('r7', 'Rd.7 Nürburgring', 'Endurance Cup', '2027-08-27', '2027-08-29', 'Nürburgring (Germany)', 'https://www.gt-world-challenge-europe.com/event/263/nürburgring'),
    ('r8', 'Rd.8 Zandvoort', 'Sprint Cup', '2027-09-17', '2027-09-19', 'Zandvoort (Netherlands)', 'https://www.gt-world-challenge-europe.com/event/264/zandvoort'),
    ('r9', 'Rd.9 Budapest (Hungaroring)', 'Sprint Cup', '2027-10-01', '2027-10-03', 'Hungaroring (Hungary)', 'https://www.gt-world-challenge-europe.com/event/267/Budapest'),
    ('r10', 'Rd.10 Barcelona', 'Endurance Cup', '2027-10-22', '2027-10-24', 'Barcelona (Spain)', 'https://www.gt-world-challenge-europe.com/event/265/barcelona'),
]


def main():
    events = []
    for code, name, cup_type, s_str, e_str, loc, url in GTWC_2027_EVENTS:
        sd = datetime.strptime(s_str, '%Y-%m-%d').date()
        ed = datetime.strptime(e_str, '%Y-%m-%d').date()
        total_days = (ed - sd).days + 1
        ev_group = f'GTWC Europe 2027 {name}'

        for d_idx in range(total_days):
            cur_str = (sd + timedelta(days=d_idx)).strftime('%Y-%m-%d')
            day_tag = f'最終日・{d_idx + 1}日目' if d_idx == total_days - 1 else f'{d_idx + 1}日目'
            events.append({
                'id': f'gt-gtwc-2027-{code}-d{d_idx + 1}',
                'category': 'motorsport',
                'series': 'GT race',
                'season': '2027',
                'eventGroup': ev_group,
                'title': f'GTWC Europe {name} ({day_tag})',
                'isAllDay': True,
                'allDayDate': cur_str,
                'autoStartUtc': f'{cur_str}T00:00:00Z',
                'durationRule': 'custom',
                'location': loc,
                'url': url,
                'memo': f'{ev_group} / {cup_type} / 開催期間: {s_str} 〜 {e_str}',
                'source': 'GT World Challenge Europe 2027公式',
            })

    # Add 24 Hours of Nürburgring 2027 (May 29, 15:00 CEST = 13:00 UTC, 24h)
    events.append({
        'id': 'gt-n24-2027-race',
        'category': 'motorsport',
        'series': 'GT race',
        'season': '2027',
        'eventGroup': '24 Hours of Nürburgring 2027',
        'title': '24 Hours of Nürburgring 決勝 (24時間)',
        'isAllDay': False,
        'autoStartUtc': '2027-05-29T13:00:00Z',
        'durationRule': 'gt_24h',
        'location': 'Nürburgring (Germany)',
        'url': 'https://www.24h-rennen.de/en/home/',
        'memo': '24 Hours of Nürburgring 2027 / 現地 2027-05-29 15:00 CEST スタート (24時間)',
        'source': 'ADAC 24h Nürburgring 2027',
    })

    out_path = r'c:\antigravity create\my-calendar-pwa\gt_race_2027_data.js'
    with open(out_path, 'w', encoding='utf-8') as f:
        f.write('// Auto-generated GT World Challenge Europe 2027 (GT race) schedule\n')
        f.write('window.GT_RACE_2027_EVENTS = ')
        f.write(json.dumps(events, ensure_ascii=False, indent=2))
        f.write(';\n')
    print(f'Total GT race 2027 events: {len(events)} -> {out_path}')


if __name__ == '__main__':
    main()
