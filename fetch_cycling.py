import urllib.request
import re
import json
import html as htmllib
from datetime import datetime, timedelta

UA = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'}
PCICAL_URL = 'https://procyclingical.com/'
PCS_RAW_PATH = r'C:\Users\SeaFo\.gemini\antigravity\brain\6a07040b-2a30-4311-a4ce-26c6bdd01e44\scratch\pcs_pasted_raw.txt'

CLASS_MAP = {
    '1.UWT': 'UWT',
    '2.UWT': 'UWT',
    '1.WWT': 'UWT',
    '2.WWT': 'UWT',
    'WC': 'WC',
    '1.Pro': 'Pro',
    '2.Pro': 'Pro',
    'CC': 'CC',
    'JC': 'CC',
    '1.1': '1',
    '2.1': '1',
    '1.2': '2',
    '2.2': '2',
    'NC': 'NC',
}

# Grand Tour Rest Days (YYYY-MM-DD)
GRAND_TOUR_REST_DAYS = {
    ('2026', 'giro'): {'2026-05-11', '2026-05-18', '2026-05-25'},
    ('2026', 'tour'): {'2026-07-13', '2026-07-20'},
    ('2026', 'vuelta'): {'2026-08-31', '2026-09-07'},
    ('2027', 'giro'): {'2027-05-17', '2027-05-24'},
    ('2027', 'tour'): {'2027-07-05', '2027-07-12', '2027-07-19'},
    ('2027', 'vuelta'): {'2027-09-13', '2027-09-20'},
}


def norm_title(s):
    s = re.sub(r'\s*-\s*(Men|ME|WE)\s*$', '', s, flags=re.I)
    s = re.sub(r'\s+(ME|WE)$', '', s, flags=re.I)
    return re.sub(r'[^a-z0-9]', '', s.lower())


def parse_pcs_raw():
    txt = open(PCS_RAW_PATH, encoding='utf-8').read()
    lines = [l.strip() for l in txt.splitlines() if l.strip()]
    races = []
    cur_yr = '2026'
    cur_gender = 'men'
    i = 0
    while i < len(lines):
        line = lines[i]
        if line.startswith('===YEAR:'):
            tag = line.split(':')[1].replace('=', '').strip()
            if tag.endswith('_WE'):
                cur_yr = tag.replace('_WE', '')
                cur_gender = 'women'
            else:
                cur_yr = tag
                cur_gender = 'men'
            i += 1
            continue
        # Date line: DD.MM or DD.MM - DD.MM
        dm = re.match(r'^(\d{2})\.(\d{2})(?:\s*-\s*(\d{2})\.(\d{2}))?$', line)
        if dm and i + 1 < len(lines):
            d1, m1 = int(dm.group(1)), int(dm.group(2))
            d2 = int(dm.group(3)) if dm.group(3) else d1
            m2 = int(dm.group(4)) if dm.group(4) else m1
            yr1 = int(cur_yr)
            yr2 = yr1 + 1 if m2 < m1 else yr1
            start_d = f'{yr1:04d}-{m1:02d}-{d1:02d}'
            end_d = f'{yr2:04d}-{m2:02d}-{d2:02d}'

            link_line = lines[i + 1]
            lm = re.match(r'^\[(.+?)\]\((https?://[^)]+)\)$', link_line)
            if lm:
                name = lm.group(1).strip()
                url = lm.group(2).strip()
                uci_cls = ''
                if i + 2 < len(lines) and not re.match(r'^\d{2}\.\d{2}', lines[i + 2]) and not lines[i + 2].startswith('===YEAR:'):
                    uci_cls = lines[i + 2].strip()
                    i += 3
                else:
                    uci_cls = '1.1'
                    i += 2
                if uci_cls not in CLASS_MAP:
                    uci_cls = '1.1'
                races.append((cur_yr, start_d, end_d, uci_cls, name, url, cur_gender))
                continue
        i += 1
    return races


def fetch_procyclingical_2027():
    h = urllib.request.urlopen(urllib.request.Request(PCICAL_URL, headers=UA), timeout=25).read().decode('utf-8', 'ignore')
    races = []
    for m in re.finditer(r'data-race-name="([^"]+)"\s+data-race-class="([^"]+)"\s+data-date-start="([^"]+)"', h):
        ctx = h[m.start():m.start() + 550]
        cat_m = re.search(r'data-category="([^"]+)"', ctx)
        if not cat_m or cat_m.group(1) != 'Men Elite':
            continue
        start_d = m.group(3).strip()
        if not start_d.startswith('2027-'):
            continue
        uci_cls = m.group(2).strip()
        if uci_cls not in CLASS_MAP:
            continue
        tds = re.findall(r'<td>(.*?)</td>', ctx, re.S)
        end_d = tds[2].strip() if len(tds) > 2 else start_d
        if not re.match(r'^\d{4}-\d{2}-\d{2}$', end_d):
            end_d = start_d
        name = htmllib.unescape(m.group(1)).strip()
        races.append(('2027', start_d, end_d, uci_cls, name, PCICAL_URL, 'men'))
    return races


def get_gt_key(yr, name, gender='men'):
    low = name.lower()
    if gender == 'women':
        if "giro d'italia women" in low:
            return (yr, 'giro_we')
        if 'tour de france femmes' in low:
            return (yr, 'tour_we')
        return None
    if "giro d'italia" in low:
        return (yr, 'giro')
    if 'tour de france' in low:
        return (yr, 'tour')
    if 'vuelta ciclista a espa' in low or 'vuelta a espa' in low:
        return (yr, 'vuelta')
    return None


def main():
    pcs_races = parse_pcs_raw()
    ical_races = fetch_procyclingical_2027()

    # Merge: PCS races first (so PCS URLs take precedence)
    merged = []
    seen_keys = set()
    for yr, start_d, end_d, uci_cls, name, url, gender in pcs_races + ical_races:
        # Adjust 2027 Vuelta official end date (Sep 26)
        if yr == '2027' and gender == 'men' and get_gt_key(yr, name, gender) == ('2027', 'vuelta'):
            end_d = '2027-09-26'
        key = (yr, gender, start_d, uci_cls, norm_title(name)[:14])
        if key in seen_keys:
            continue
        seen_keys.add(key)
        merged.append((yr, start_d, end_d, uci_cls, name, url, gender))

    merged.sort(key=lambda x: (x[1], x[6], x[3], x[4]))

    events = []
    cls_counts = {'2026': {'UWT': 0, 'Pro': 0, '1': 0}, '2027': {'UWT': 0, 'Pro': 0, '1': 0}}
    gender_counts = {'men': 0, 'women': 0}

    for r_idx, (yr, s_str, e_str, uci_cls, name, url, gender) in enumerate(merged, 1):
        rc = CLASS_MAP[uci_cls]
        cls_counts[yr][rc] = cls_counts[yr].get(rc, 0) + 1
        gender_counts[gender] += 1
        sd = datetime.strptime(s_str, '%Y-%m-%d').date()
        ed = datetime.strptime(e_str, '%Y-%m-%d').date()
        if ed < sd:
            ed = sd
        total_days = (ed - sd).days + 1
        g_prefix = '[女子] ' if gender == 'women' else ''
        ev_group = f'{yr} {g_prefix}{name} [{uci_cls}]'

        gt_key = get_gt_key(yr, name, gender)
        rest_set = GRAND_TOUR_REST_DAYS.get(gt_key, set()) if gt_key else set()
        stage_num = 0
        rest_num = 0

        for d_idx in range(total_days):
            cur_str = (sd + timedelta(days=d_idx)).strftime('%Y-%m-%d')
            if total_days == 1:
                title = f'{name} [{uci_cls}]'
            elif cur_str in rest_set:
                rest_num += 1
                title = f'{name} (休息日 {rest_num} / Rest Day) [{uci_cls}]'
            elif gt_key:
                stage_num += 1
                title = f'{name} (Stage {stage_num}) [{uci_cls}]'
            else:
                day_tag = f'最終日・{d_idx + 1}日目' if d_idx == total_days - 1 else f'{d_idx + 1}日目'
                title = f'{name} ({day_tag}) [{uci_cls}]'

            events.append({
                'id': f'uci-{yr}-{gender}-{r_idx}-d{d_idx + 1}',
                'category': 'cycling',
                'series': 'UCI',
                'gender': gender,
                'raceClass': rc,
                'uciClass': uci_cls,
                'season': yr,
                'eventGroup': ev_group,
                'title': title,
                'isAllDay': True,
                'allDayDate': cur_str,
                'autoStartUtc': f'{cur_str}T00:00:00Z',
                'durationRule': 'cycling_stage',
                'location': '休息日 (Rest Day)' if cur_str in rest_set else f'{"女子" if gender == "women" else "男子"} / UCI {uci_cls}',
                'url': url,
                'memo': f'区分: {"女子 (Women Elite)" if gender == "women" else "男子 (Men Elite)"} / クラス: {uci_cls} / 開催期間: {s_str} 〜 {e_str}',
                'source': f'PCS / ProCyclingiCal ({yr})',
            })

    out_path = r'c:\antigravity create\my-calendar-pwa\cycling_2027_data.js'
    with open(out_path, 'w', encoding='utf-8') as f:
        f.write('// Auto-generated UCI Road 2026 & 2027 (Men & Women, incl. Grand Tour Rest Days)\n')
        f.write('window.CYCLING_2027_EVENTS = ')
        f.write(json.dumps(events, ensure_ascii=False, indent=2))
        f.write(';\n')

    print(f'Merged races: {len(merged)} (men={gender_counts["men"]}, women={gender_counts["women"]}) | 2026: {cls_counts["2026"]} | 2027: {cls_counts["2027"]}')
    print(f'Total cycling events: {len(events)} -> {out_path}')


if __name__ == '__main__':
    main()
