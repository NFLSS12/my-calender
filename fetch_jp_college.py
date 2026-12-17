import os
import hashlib
import urllib.request

def stable_hash_num(s, mod):
    return int(hashlib.md5(s.encode('utf-8')).hexdigest()[:8], 16) % mod
import re
import json
import unicodedata
from html.parser import HTMLParser
from datetime import datetime, timezone, timedelta

JST = timezone(timedelta(hours=9))
UA = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'}

def fetch_html(url):
    req = urllib.request.Request(url, headers=UA)
    raw = urllib.request.urlopen(req, timeout=20).read()
    for enc in ('utf-8', 'cp932', 'euc-jp'):
        try:
            return raw.decode(enc)
        except UnicodeDecodeError:
            continue
    return raw.decode('utf-8', 'ignore')

def clean_text(s):
    s = unicodedata.normalize('NFKC', s or '')
    s = s.replace('\xa0', ' ').strip()
    s = re.sub(r'\s+', ' ', s)
    return s

class TableParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.tables = []
        self._cur_table = None
        self._cur_row = None
        self._cur_cell = None
        self._in_td = False

    def handle_starttag(self, tag, attrs):
        if tag == 'table':
            self._cur_table = []
        elif tag == 'tr' and self._cur_table is not None:
            self._cur_row = []
        elif tag in ('td', 'th') and self._cur_row is not None:
            self._cur_cell = []
            self._in_td = True

    def handle_endtag(self, tag):
        if tag in ('td', 'th') and self._in_td:
            text = clean_text(''.join(self._cur_cell))
            self._cur_row.append(text)
            self._cur_cell = None
            self._in_td = False
        elif tag == 'tr' and self._cur_row is not None:
            if any(c for c in self._cur_row):
                self._cur_table.append(self._cur_row)
            self._cur_row = None
        elif tag == 'table' and self._cur_table is not None:
            if self._cur_table:
                self.tables.append(self._cur_table)
            self._cur_table = None

    def handle_data(self, data):
        if self._in_td and self._cur_cell is not None:
            self._cur_cell.append(data)

def parse_tables(html):
    p = TableParser()
    p.feed(html)
    return p.tables

def make_utc_iso(year, month, day, time_str):
    m = re.search(r'(\d{1,2}):(\d{2})', time_str or '')
    if not m:
        return None, True, f"{year:04d}-{month:02d}-{day:02d}"
    hh, mm = int(m.group(1)), int(m.group(2))
    dt_jst = datetime(year, month, day, hh, mm, tzinfo=JST)
    dt_utc = dt_jst.astimezone(timezone.utc)
    return dt_utc.strftime('%Y-%m-%dT%H:%M:%SZ'), False, None

def clean_matchup(text):
    # スコア表記 "0-28" や "0－28" を " vs " に整形
    t = clean_text(text)
    t = re.sub(r'\s*\d+\s*[-－―]\s*\d+\s*', ' vs ', t)
    t = re.sub(r'\s*[-－―]\s*', ' vs ', t)
    t = re.sub(r'\s+', ' ', t).strip()
    return t

def fetch_kcfa_top8():
    url = 'https://www.kcfa.jp/schedule_league/'
    html = fetch_html(url)
    # TOP8セクションを切り出す
    m = re.search(r'TOP8.*?<table.*?</table>', html, re.S)
    if not m:
        return []
    tables = parse_tables(m.group(0))
    items = []
    for tbl in tables:
        for row in tbl:
            if len(row) < 5:
                continue
            dm = re.match(r'^(\d{1,2})/(\d{1,2})$', row[0])
            if not dm:
                continue
            month, day = int(dm.group(1)), int(dm.group(2))
            year = 2026 if month >= 4 else 2027
            venue = row[2]
            sec = row[-1] if re.match(r'^\d+$', row[-1]) else ''
            # 第1〜第4試合 (col 3/4, 5/6, 7/8, 9/10)
            for idx, col in enumerate([3, 5, 7, 9], start=1):
                if col + 1 >= len(row):
                    continue
                match_str = row[col]
                ko_str = row[col + 1]
                if not match_str or match_str in ('-', '―'):
                    continue
                title = clean_matchup(match_str)
                iso, is_allday, allday_ds = make_utc_iso(year, month, day, ko_str)
                if not iso:
                    dt_jst = datetime(year, month, day, 12, 0, tzinfo=JST)
                    iso = dt_jst.astimezone(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
                ev = {
                    'id': f"kcfa-top8-{year}{month:02d}{day:02d}-{idx}-{stable_hash_num(title, 10000)}",
                    'category': 'football',
                    'series': '学生アメフト',
                    'season': '2026',
                    'eventGroup': 'KCFA 2026 TOP8',
                    'title': title,
                    'isAllDay': is_allday,
                    'autoStartUtc': iso,
                    'durationRule': 'jp_college',
                    'location': venue,
                    'url': url,
                    'memo': f"関東学生1部 TOP8 第{sec}節" if sec else "関東学生1部 TOP8",
                    'source': 'KCFA'
                }
                if allday_ds:
                    ev['allDayDate'] = allday_ds
                items.append(ev)
    return items

def fetch_kcfa_playoff():
    url = 'https://www.kcfa.jp/playoff/?season=2026'
    html = fetch_html(url)
    tables = parse_tables(html)
    items = []
    for tbl in tables:
        if not tbl:
            continue
        header_str = ' '.join(tbl[0])
        if 'ラウンド' in header_str:
            # 全日本大学選手権
            for row in tbl[1:]:
                if len(row) < 5:
                    continue
                dm = re.match(r'^(\d{1,2})/(\d{1,2})$', row[0])
                if not dm:
                    continue
                month, day = int(dm.group(1)), int(dm.group(2))
                year = 2026 if month >= 4 else 2027
                ko_str, venue = row[2], row[3]
                # 対戦列とラウンド列（スコア列が分かれている場合があるため結合して整形）
                round_name = row[-1]
                match_raw = ' '.join(row[4:-1])
                match_title = clean_matchup(match_raw)
                title = f"{round_name}: {match_title}" if round_name else match_title
                iso, is_allday, allday_ds = make_utc_iso(year, month, day, ko_str)
                if not iso:
                    iso = datetime(year, month, day, 12, 0, tzinfo=JST).astimezone(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
                ev = {
                    'id': f"kcfa-po-{year}{month:02d}{day:02d}-{stable_hash_num(title, 100000)}",
                    'category': 'football',
                    'series': '学生アメフト',
                    'season': '2026',
                    'eventGroup': '2026 全日本大学選手権',
                    'title': title,
                    'isAllDay': is_allday,
                    'autoStartUtc': iso,
                    'durationRule': 'jp_college',
                    'location': venue,
                    'url': url,
                    'memo': f"全日本大学アメリカンフットボール選手権 ({round_name})",
                    'source': 'KCFA'
                }
                if allday_ds:
                    ev['allDayDate'] = allday_ds
                items.append(ev)
        elif '備 考' in header_str or '備考' in header_str:
            # 順位決定戦・チャレンジマッチ・入れ替え戦 -> TOP8が絡むもののみ
            for row in tbl[1:]:
                if len(row) < 5:
                    continue
                row_text = ' '.join(row)
                if 'TOP8' not in row_text.upper():
                    continue
                dm = re.match(r'^(\d{1,2})/(\d{1,2})$', row[0])
                if not dm:
                    continue
                month, day = int(dm.group(1)), int(dm.group(2))
                year = 2026 if month >= 4 else 2027
                ko_str, venue = row[2], row[3]
                match_raw = ' '.join(row[4:-1]) if len(row) > 5 else row[4]
                match_title = clean_matchup(match_raw)
                title = f"TOP8入替戦: {match_title}"
                iso, is_allday, allday_ds = make_utc_iso(year, month, day, ko_str)
                if not iso:
                    iso = datetime(year, month, day, 12, 0, tzinfo=JST).astimezone(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
                ev = {
                    'id': f"kcfa-promo-{year}{month:02d}{day:02d}-{stable_hash_num(title, 100000)}",
                    'category': 'football',
                    'series': '学生アメフト',
                    'season': '2026',
                    'eventGroup': 'KCFA 2026 TOP8入替戦',
                    'title': title,
                    'isAllDay': is_allday,
                    'autoStartUtc': iso,
                    'durationRule': 'jp_college',
                    'location': venue,
                    'url': url,
                    'memo': "関東学生1部 TOP8 チャレンジマッチ / 入替戦",
                    'source': 'KCFA'
                }
                if allday_ds:
                    ev['allDayDate'] = allday_ds
                items.append(ev)
    return items

def fetch_kansai_div1():
    url = 'https://www.kansai-football.jp/schedule/'
    html = fetch_html(url)
    tables = parse_tables(html)
    items = []
    cur_month = None
    cur_day = None
    cur_venue = ''

    for tbl in tables:
        for row in tbl:
            if not row:
                continue
            # 先頭セルが日付かチェック
            idx_offset = 0
            dm = re.match(r'^(\d{1,2})月(\d{1,2})日$', row[0])
            if dm:
                cur_month, cur_day = int(dm.group(1)), int(dm.group(2))
                # 構造: [月日, 曜, 会場, TICKET, 時間, Div., C, Team1, Score, W, Team2, ...]
                if len(row) >= 3:
                    cur_venue = row[2]
                idx_offset = 4 # 時間セルの位置
            else:
                # 日付・会場がrowspanで省略された2試合目以降
                # 先頭に時間 (HH:MM) が来るか確認
                if re.match(r'^\d{1,2}:\d{2}$', row[0]):
                    idx_offset = 0
                elif len(row) > 1 and re.match(r'^\d{1,2}:\d{2}$', row[1]):
                    idx_offset = 1
                else:
                    continue

            if cur_month is None or idx_offset + 1 >= len(row):
                continue
            ko_str = row[idx_offset]
            div_str = row[idx_offset + 1] if idx_offset + 1 < len(row) else ''
            if div_str.strip() not in ('1', 'Div.1', 'Div1'):
                continue

            # 対戦チーム抽出 (C / W マークやスコアを除外して2チームを取る)
            rest = row[idx_offset + 2:]
            teams = []
            for cell in rest:
                c = cell.strip()
                if not c or c in ('C', 'W', '▶', '○', '●', '調整中', '生中継', '録画'):
                    continue
                if re.match(r'^\d+\s*[-－]\s*\d+$', c):
                    continue
                if any(x in c for x in ('TV', 'テレビ', '放送', 'GAORA', 'J SPORTS', 'rtv', 'アメフトライブ', '毎日', '関西')):
                    # 放送局セルの可能性があるが大学名「関西学院大学」「関西大学」は残す
                    if '大学' not in c:
                        continue
                if '大学' in c or '大' in c or len(teams) < 2:
                    teams.append(c)
                if len(teams) == 2:
                    break
            if len(teams) < 2:
                continue

            title = f"{teams[0]} vs {teams[1]}"
            year = 2026 if cur_month >= 4 else 2027
            iso, is_allday, allday_ds = make_utc_iso(year, cur_month, cur_day, ko_str)
            if not iso:
                iso = datetime(year, cur_month, cur_day, 12, 0, tzinfo=JST).astimezone(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')

            ev = {
                'id': f"kansai-div1-{year}{cur_month:02d}{cur_day:02d}-{stable_hash_num(title+ko_str, 100000)}",
                'category': 'football',
                'series': '学生アメフト',
                'season': '2026',
                'eventGroup': '関西学生 2026 Div.1',
                'title': title,
                'isAllDay': is_allday,
                'autoStartUtc': iso,
                'durationRule': 'jp_college',
                'location': cur_venue,
                'url': url,
                'memo': "関西学生アメリカンフットボール連盟 Div.1",
                'source': '関西学生連盟'
            }
            if allday_ds:
                ev['allDayDate'] = allday_ds
            items.append(ev)
    return items

def main():
    top8 = fetch_kcfa_top8()
    po = fetch_kcfa_playoff()
    kansai = fetch_kansai_div1()
    all_items = top8 + po + kansai
    all_items.sort(key=lambda x: x['autoStartUtc'])

    out_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'jp_college_2026_data.js')
    with open(out_path, 'w', encoding='utf-8') as f:
        f.write('// Auto-generated from KCFA and Kansai Collegiate American Football Association\n')
        f.write('window.JP_COLLEGE_2026_EVENTS = ')
        json.dump(all_items, f, ensure_ascii=False, indent=2)
        f.write(';\n')

    print(f"KCFA TOP8: {len(top8)}, KCFA Playoff/Promo: {len(po)}, Kansai Div1: {len(kansai)}, Total: {len(all_items)}")

if __name__ == '__main__':
    main()
