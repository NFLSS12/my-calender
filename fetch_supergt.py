import json
from datetime import datetime, timedelta, timezone

JST = timezone(timedelta(hours=9))
SOURCE_URL = 'https://supergt.net/news_race_report/2027%E5%B9%B4%E3%81%AEsuper-gt%E3%82%AB%E3%83%AC%E3%83%B3%E3%83%80%E3%83%BC%EF%BC%88%E4%BA%88%E5%AE%9A%EF%BC%89%E3%82%92%E7%99%BA%E8%A1%A8'

# 2027年 SUPER GT 公式カレンダー（予定）
# (round_label, short_circuit, quali_date, race_date, location)
SGT_2027_ROUNDS = [
    ('Rd.1', '岡山', '2027-04-03', '2027-04-04', '岡山国際サーキット (岡山県)'),
    ('Rd.2', '富士', '2027-05-03', '2027-05-04', '富士スピードウェイ (静岡県)'),
    ('Rd.3', 'セパン', '2027-06-18', '2027-06-19', 'セパン・インターナショナル・サーキット (マレーシア)'),
    ('Rd.4', '鈴鹿', '2027-07-31', '2027-08-01', '鈴鹿サーキット (三重県)'),
    ('IGTC 鈴鹿1000km', '鈴鹿1000km', '2027-09-04', '2027-09-05', '鈴鹿サーキット (三重県) ※GT300のみ'),
    ('Rd.5', 'SUGO', '2027-09-18', '2027-09-19', 'スポーツランドSUGO (宮城県)'),
    ('Rd.6', 'オートポリス', '2027-10-16', '2027-10-17', 'オートポリス (大分県)'),
    ('Rd.7', '富士', '2027-11-06', '2027-11-07', '富士スピードウェイ (静岡県)'),
    ('Rd.8', 'もてぎ', '2027-11-20', '2027-11-21', 'モビリティリゾートもてぎ (栃木県)'),
]


def to_utc_1400_jst(date_str):
    d = datetime.strptime(date_str, '%Y-%m-%d').date()
    dt_jst = datetime(d.year, d.month, d.day, 14, 0, tzinfo=JST)
    return dt_jst.astimezone(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')


def main():
    events = []
    for idx, (rd, short_name, q_date, r_date, loc) in enumerate(SGT_2027_ROUNDS, 1):
        ev_group = f'SUPER GT 2027 {rd} {short_name}' if rd != 'IGTC 鈴鹿1000km' else 'SUPER GT 2027 IGTC/鈴鹿1000km (GT300)'
        slug = rd.lower().replace('.', '').replace(' ', '-')

        # 予選 (14:00 JST / 90分)
        events.append({
            'id': f'sgt-2027-{idx}-{slug}-quali',
            'category': 'motorsport',
            'series': 'SUPER GT',
            'season': '2027',
            'eventGroup': ev_group,
            'title': f'SUPER GT 予選 ({rd} {short_name})',
            'isAllDay': False,
            'autoStartUtc': to_utc_1400_jst(q_date),
            'durationRule': 'sgt_quali',
            'location': loc,
            'url': SOURCE_URL,
            'memo': f'{ev_group} / 開始時刻仮設定（14:00〜・1時間半）',
            'source': 'SUPER GT 2027公式予定',
        })

        # 決勝 (14:00 JST / 150分)
        events.append({
            'id': f'sgt-2027-{idx}-{slug}-race',
            'category': 'motorsport',
            'series': 'SUPER GT',
            'season': '2027',
            'eventGroup': ev_group,
            'title': f'SUPER GT 決勝 ({rd} {short_name})',
            'isAllDay': False,
            'autoStartUtc': to_utc_1400_jst(r_date),
            'durationRule': 'sgt_race',
            'location': loc,
            'url': SOURCE_URL,
            'memo': f'{ev_group} / 開始時刻仮設定（14:00〜・2時間半）',
            'source': 'SUPER GT 2027公式予定',
        })

    out_path = r'c:\antigravity create\my-calendar-pwa\supergt_2027_data.js'
    with open(out_path, 'w', encoding='utf-8') as f:
        f.write('// Auto-generated SUPER GT 2027 schedule\n')
        f.write('window.SUPERGT_2027_EVENTS = ')
        f.write(json.dumps(events, ensure_ascii=False, indent=2))
        f.write(';\n')
    print(f'Total SUPER GT 2027 events: {len(events)} -> {out_path}')


if __name__ == '__main__':
    main()
