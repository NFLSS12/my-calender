import json
from datetime import datetime, timedelta, timezone

JST = timezone(timedelta(hours=9))

# 2027年 全日本スーパーフォーミュラ選手権 カレンダー (autosport web 記事より)
# (Friday date YYYY-MM-DD, short_circuit, full_location, note, format_type)
# format_type: '2race_3day' (金〜日) or '1race_2day' (土〜日: 2026年オートポリス/SUGO実績に基づく)
SF_2027_ROUNDS = [
    ('2027-03-12', '鈴鹿', '鈴鹿サーキット', '', '2race_3day'),
    ('2027-04-16', 'もてぎ', 'モビリティリゾートもてぎ', '', '2race_3day'),
    ('2027-05-14', 'オートポリス', 'オートポリス', '1レース制予想', '1race_2day'),
    ('2027-06-25', 'SUGO', 'スポーツランドSUGO', '1レース制予想', '1race_2day'),
    ('2027-07-16', '富士', '富士スピードウェイ', '', '2race_3day'),
    ('2027-10-08', '富士', '富士スピードウェイ', '', '2race_3day'),
    ('2027-11-26', '鈴鹿', '鈴鹿サーキット', 'JAF鈴鹿グランプリ', '2race_3day'),
]

# 2026年 もてぎ戦 (superformula.net/sf3/race/24415/) 参考: 3日間・2レース制 (JST)
TEMPLATE_3DAY = [
    (0, 10, 10, 'fp1', 'フリー走行1 (FP1)', 'sf_fp'),
    (0, 14, 30, 'fp2', 'フリー走行2 (FP2)', 'sf_fp'),
    (1, 9, 30, 'q1', '予選 (Q1〜Q2)', 'sf_quali'),
    (1, 14, 45, 'r1', '決勝レース (第1レース)', 'sf_race'),
    (2, 10, 10, 'q2', '予選 (Q1〜Q2)', 'sf_quali'),
    (2, 14, 45, 'r2', '決勝レース (第2レース)', 'sf_race'),
]

# 2026年 オートポリス/SUGO実績参考: 2日間・1レース制 (JST)
TEMPLATE_2DAY = [
    (1, 9, 30, 'fp1', 'フリー走行1 (FP1)', 'sf_fp'),
    (1, 14, 30, 'q1', '予選 (Q1〜Q2)', 'sf_quali'),
    (2, 9, 30, 'fp2', 'フリー走行2 (FP2)', 'sf_fp'),
    (2, 14, 30, 'r1', '決勝レース', 'sf_race'),
]

ARTICLE_URL = 'https://www.as-web.jp/super-formula/1339237?all'


def main():
    events = []
    for idx, (fri_str, short_name, full_loc, note, fmt) in enumerate(SF_2027_ROUNDS, 1):
        fri = datetime.strptime(fri_str, '%Y-%m-%d').date()
        group_suffix = f' ({note})' if note else ''
        ev_group = f'Super Formula 2027 Rd.{idx} {short_name}{group_suffix}'
        tpl = TEMPLATE_2DAY if fmt == '1race_2day' else TEMPLATE_3DAY

        for day_off, hr, mn, code, label, rule in tpl:
            dt_jst = datetime(fri.year, fri.month, fri.day, hr, mn, tzinfo=JST) + timedelta(days=day_off)
            dt_utc = dt_jst.astimezone(timezone.utc)
            events.append({
                'id': f'sf-2027-r{idx}-{code}',
                'category': 'motorsport',
                'series': 'Super Formula',
                'season': '2027',
                'eventGroup': ev_group,
                'title': f'Super Formula {label} ({short_name})',
                'isAllDay': False,
                'autoStartUtc': dt_utc.strftime('%Y-%m-%dT%H:%M:%SZ'),
                'durationRule': rule,
                'location': full_loc,
                'url': ARTICLE_URL,
                'memo': f'{ev_group} / 2026年大会参考の予想時刻（予選はQ1・Q2統合）',
                'source': 'Super Formula 2027予想（2026参考）',
            })

    out_path = r'c:\antigravity create\my-calendar-pwa\sf_2027_data.js'
    with open(out_path, 'w', encoding='utf-8') as f:
        f.write('// Auto-generated Super Formula 2027 schedule (estimated from 2026 3-day & 2-day formats)\n')
        f.write('window.SF_2027_EVENTS = ')
        f.write(json.dumps(events, ensure_ascii=False, indent=2))
        f.write(';\n')
    print(f'Total SF 2027 events: {len(events)} -> {out_path}')


if __name__ == '__main__':
    main()
