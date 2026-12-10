import json
from datetime import datetime, timedelta, timezone

NEWS_URL = 'https://www.fiawec.com/en/news/fia-wec-reveals-nine-round-2027-calendar-as-series-expands/13598'

# 2027年 FIA WEC カレンダー全9戦
# (rd_num, short_name, group_title, location, utc_offset_hours, sessions)
# sessions: list of (date_str YYYY-MM-DD, local_h, local_m, code, title_label, rule)

WEC_2027_ROUNDS = [
    (
        1,
        'Qatar 1812km',
        'WEC 2027 Rd.1 Qatar 1812km',
        'Lusail International Circuit (Qatar)',
        3,
        [
            ('2027-03-25', 11, 30, 'fp1', 'FP1 (フリー走行1)', 'wec_fp12'),
            ('2027-03-25', 16, 30, 'fp2', 'FP2 (フリー走行2)', 'wec_fp12'),
            ('2027-03-26', 12, 0, 'fp3', 'FP3 (フリー走行3)', 'wec_fp3'),
            ('2027-03-26', 16, 0, 'quali', '予選 (Qualifying & Hyperpole)', 'wec_quali'),
            ('2027-03-27', 12, 0, 'race', '決勝 Qatar 1812km (約10時間)', 'wec_race_10h'),
        ],
    ),
    (
        2,
        'Imola 6h',
        'WEC 2027 Rd.2 6 Hours of Imola',
        'Autodromo Enzo e Dino Ferrari (Imola, Italy)',
        2,
        [
            # 2026 Imola実績参考 (現地時間)
            ('2027-04-09', 10, 15, 'fp1', 'FP1 (フリー走行1)', 'wec_fp12'),
            ('2027-04-09', 15, 15, 'fp2', 'FP2 (フリー走行2)', 'wec_fp12'),
            ('2027-04-10', 10, 30, 'fp3', 'FP3 (フリー走行3)', 'wec_fp3'),
            ('2027-04-10', 14, 30, 'quali', '予選 (Qualifying & Hyperpole)', 'wec_quali'),
            ('2027-04-11', 13, 0, 'race', '決勝 6 Hours of Imola', 'wec_race_6h'),
        ],
    ),
    (
        3,
        'Silverstone 6h',
        'WEC 2027 Rd.3 6 Hours of Silverstone',
        'Silverstone Circuit (UK)',
        1,
        [
            ('2027-04-23', 11, 30, 'fp1', 'FP1 (フリー走行1)', 'wec_fp12'),
            ('2027-04-23', 16, 0, 'fp2', 'FP2 (フリー走行2)', 'wec_fp12'),
            ('2027-04-24', 11, 0, 'fp3', 'FP3 (フリー走行3)', 'wec_fp3'),
            ('2027-04-24', 15, 0, 'quali', '予選 (Qualifying & Hyperpole)', 'wec_quali'),
            ('2027-04-25', 12, 0, 'race', '決勝 6 Hours of Silverstone', 'wec_race_6h'),
        ],
    ),
    (
        4,
        'Spa 6h',
        'WEC 2027 Rd.4 6 Hours of Spa-Francorchamps',
        'Circuit de Spa-Francorchamps (Belgium)',
        2,
        [
            ('2027-05-13', 11, 30, 'fp1', 'FP1 (フリー走行1)', 'wec_fp12'),
            ('2027-05-13', 16, 0, 'fp2', 'FP2 (フリー走行2)', 'wec_fp12'),
            ('2027-05-14', 11, 0, 'fp3', 'FP3 (フリー走行3)', 'wec_fp3'),
            ('2027-05-14', 14, 40, 'quali', '予選 (Qualifying & Hyperpole)', 'wec_quali'),
            ('2027-05-15', 13, 0, 'race', '決勝 6 Hours of Spa', 'wec_race_6h'),
        ],
    ),
    (
        5,
        'Le Mans 24h',
        'WEC 2027 Rd.5 24 Hours of Le Mans',
        'Circuit de la Sarthe (Le Mans, France)',
        2,
        [
            # 2026 Le Mans実績参考 (現地時間 CEST): FP1/3=3h, FP2/4=2h
            ('2027-06-09', 14, 0, 'fp1', 'FP1 (フリー走行1)', 'wec_lm_fp_long'),
            ('2027-06-09', 18, 45, 'quali', '予選 (Qualifying)', 'wec_quali'),
            ('2027-06-09', 22, 0, 'fp2', 'FP2 (フリー走行2)', 'wec_lm_fp_short'),
            ('2027-06-10', 14, 45, 'fp3', 'FP3 (フリー走行3)', 'wec_lm_fp_long'),
            ('2027-06-10', 20, 0, 'hyperpole', 'Hyperpole (ハイパーポール)', 'wec_quali'),
            ('2027-06-10', 23, 0, 'fp4', 'FP4 (フリー走行4)', 'wec_lm_fp_short'),
            ('2027-06-12', 16, 0, 'race', '決勝 24 Hours of Le Mans', 'wec_race_24h'),
        ],
    ),
    (
        6,
        'São Paulo 6h',
        'WEC 2027 Rd.6 6 Hours of São Paulo',
        'Autódromo José Carlos Pace (Interlagos, Brazil)',
        -3,
        [
            # 2026 São Paulo実績参考 (現地時間 BRT UTC-3)
            ('2027-07-09', 11, 0, 'fp1', 'FP1 (フリー走行1)', 'wec_fp12'),
            ('2027-07-09', 15, 50, 'fp2', 'FP2 (フリー走行2)', 'wec_fp12'),
            ('2027-07-10', 10, 10, 'fp3', 'FP3 (フリー走行3)', 'wec_fp3'),
            ('2027-07-10', 14, 30, 'quali', '予選 (Qualifying & Hyperpole)', 'wec_quali'),
            ('2027-07-11', 11, 30, 'race', '決勝 6 Hours of São Paulo', 'wec_race_6h'),
        ],
    ),
    (
        7,
        'Lone Star 6h',
        'WEC 2027 Rd.7 Lone Star Le Mans (Austin)',
        'Circuit of the Americas (Austin, USA)',
        -5,
        [
            # 2026 Lone Star実績参考 (現地時間 CDT UTC-5)
            ('2027-09-10', 11, 30, 'fp1', 'FP1 (フリー走行1)', 'wec_fp12'),
            ('2027-09-10', 16, 0, 'fp2', 'FP2 (フリー走行2)', 'wec_fp12'),
            ('2027-09-11', 11, 0, 'fp3', 'FP3 (フリー走行3)', 'wec_fp3'),
            ('2027-09-11', 15, 0, 'quali', '予選 (Qualifying & Hyperpole)', 'wec_quali'),
            ('2027-09-12', 13, 0, 'race', '決勝 Lone Star Le Mans (6時間)', 'wec_race_6h'),
        ],
    ),
    (
        8,
        'Fuji 6h',
        'WEC 2027 Rd.8 6 Hours of Fuji',
        '富士スピードウェイ (静岡県)',
        9,
        [
            # 2026 Fuji実績参考 (現地時間 JST UTC+9)
            ('2027-09-24', 10, 15, 'fp1', 'FP1 (フリー走行1)', 'wec_fp12'),
            ('2027-09-24', 14, 30, 'fp2', 'FP2 (フリー走行2)', 'wec_fp12'),
            ('2027-09-25', 9, 30, 'fp3', 'FP3 (フリー走行3)', 'wec_fp3'),
            ('2027-09-25', 14, 0, 'quali', '予選 (Qualifying & Hyperpole)', 'wec_quali'),
            ('2027-09-26', 11, 0, 'race', '決勝 6 Hours of Fuji', 'wec_race_6h'),
        ],
    ),
    (
        9,
        'Bahrain 8h',
        'WEC 2027 Rd.9 8 Hours of Bahrain',
        'Bahrain International Circuit (Sakhir, Bahrain)',
        3,
        [
            ('2027-11-04', 12, 15, 'fp1', 'FP1 (フリー走行1)', 'wec_fp12'),
            ('2027-11-04', 17, 30, 'fp2', 'FP2 (フリー走行2)', 'wec_fp12'),
            ('2027-11-05', 12, 0, 'fp3', 'FP3 (フリー走行3)', 'wec_fp3'),
            ('2027-11-05', 16, 0, 'quali', '予選 (Qualifying & Hyperpole)', 'wec_quali'),
            ('2027-11-06', 14, 0, 'race', '決勝 8 Hours of Bahrain', 'wec_race_8h'),
        ],
    ),
]


def main():
    events = []
    for rd_num, short_name, group_title, loc, tz_hrs, sessions in WEC_2027_ROUNDS:
        local_tz = timezone(timedelta(hours=tz_hrs))
        for date_str, hr, mn, code, label, rule in sessions:
            d = datetime.strptime(date_str, '%Y-%m-%d').date()
            dt_local = datetime(d.year, d.month, d.day, hr, mn, tzinfo=local_tz)
            dt_utc = dt_local.astimezone(timezone.utc)
            events.append({
                'id': f'wec-2027-r{rd_num}-{code}',
                'category': 'motorsport',
                'series': 'WEC',
                'season': '2027',
                'eventGroup': group_title,
                'title': f'WEC {label} ({short_name})',
                'isAllDay': False,
                'autoStartUtc': dt_utc.strftime('%Y-%m-%dT%H:%M:%SZ'),
                'durationRule': rule,
                'location': loc,
                'url': NEWS_URL,
                'memo': f'{group_title} / 2026年タイムテーブル参考',
                'source': 'WEC 2027予想（2026参考）',
            })

    out_path = r'c:\antigravity create\my-calendar-pwa\wec_2027_data.js'
    with open(out_path, 'w', encoding='utf-8') as f:
        f.write('// Auto-generated FIA WEC 2027 (9-round) schedule\n')
        f.write('window.WEC_2027_EVENTS = ')
        f.write(json.dumps(events, ensure_ascii=False, indent=2))
        f.write(';\n')
    print(f'Total WEC 2027 events: {len(events)} -> {out_path}')


if __name__ == '__main__':
    main()
