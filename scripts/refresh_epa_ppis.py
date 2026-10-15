"""Build the chat snapshot from EPA's active Section 3 XML (standard library only)."""
import argparse
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
import re
import tempfile
import urllib.request
import xml.etree.ElementTree as ET
import zipfile

SOURCE = 'https://www.epa.gov/ingredients-used-pesticide-products/ppis-download-product-information-data'
DOWNLOAD = 'https://www3.epa.gov/pesticides/PPISdata/PPIS-XML.zip'
DICTIONARY = 'https://www.epa.gov/sites/default/files/2021-01/documents/ppis-data-dictionary.pdf'
ROOT = Path(__file__).resolve().parents[1]

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--archive', type=Path, help='Use a previously downloaded official ZIP')
    parser.add_argument('--formula-archive', type=Path)
    parser.add_argument('--chemname-archive', type=Path)
    args = parser.parse_args()
    with tempfile.TemporaryDirectory(prefix='beeaware-ppis-') as temporary:
        archive = args.archive or Path(temporary) / 'PPIS-XML.zip'
        if not args.archive:
            urllib.request.urlretrieve(DOWNLOAD, archive)
        # EPA's XML currently has empty FORMULATIONLIST nodes. Join the published
        # fixed-width tables using the documented 2021 data dictionary, not guesses.
        table_files = {}
        for table, supplied in [('formula', args.formula_archive), ('chemname', args.chemname_archive)]:
            path = supplied or Path(temporary) / f'{table}.zip'
            if not supplied:
                urllib.request.urlretrieve(f'https://www3.epa.gov/pesticides/PPISdata/{table}.zip', path)
            with zipfile.ZipFile(path) as table_zip:
                info = table_zip.getinfo(f'{table}.txt')
                table_files[table] = {'lines': table_zip.read(info).decode('latin-1').split('\n'), 'date': '%04d-%02d-%02d' % info.date_time[:3], 'sha256': hashlib.sha256(path.read_bytes()).hexdigest()}
        chemicals = {}
        for line in table_files['chemname']['lines']:
            line = line.removesuffix('\r')
            if not line:
                continue
            if len(line) != 297:
                raise ValueError('Unexpected chemical vocabulary format')
            code, chemical_name = line[:6], line[26:296].strip()
            item = chemicals.setdefault(code, {'name': chemical_name, 'aliases': []})
            # A chemical's trade-name synonym must not turn an ambiguous brand
            # (e.g. Roundup) into a confirmed ingredient for every product.
            if line[6:26].strip() not in ['Trade', 'Discontinued Name'] and chemical_name not in item['aliases']:
                item['aliases'].append(chemical_name)
            if line[296] == 'Y':
                item['name'] = chemical_name
        formulations = {}
        for line in table_files['formula']['lines']:
            line = line.removesuffix('\r')
            if not line:
                continue
            if len(line) != 24 or not line[:17].isdigit() or not re.fullmatch(r'\d{7}|\d+\.\d+', line[17:24]):
                raise ValueError('Unexpected formulation format')
            registration = f'{int(line[:6])}-{int(line[6:11])}'
            value = line[17:24]
            percent = float(value) if '.' in value else int(value) / 10000
            # Preserve the ingredient identity, but never repeat impossible source
            # percentages as facts. EPA's current table contains a few >100 entries.
            if not 0 <= percent <= 100:
                percent = None
            formulations.setdefault(registration, []).append([line[11:17], percent])
        with zipfile.ZipFile(archive) as zipped:
            names = [name for name in zipped.namelist() if re.fullmatch(r'PPIS-SEC3-ACTIVE-\d{2}-\d{2}-\d{4}\.xml', name)]
            if len(names) != 1:
                raise ValueError('Expected exactly one active Section 3 XML file')
            name = names[0]
            month, day, year = name.removesuffix('.xml').split('-')[-3:]
            products = []
            with zipped.open(name) as stream:
                for _, element in ET.iterparse(stream, events=('end',)):
                    if element.tag != 'PRODUCT':
                        continue
                    def text(path):
                        return element.findtext(path, '').strip()
                    registration = text('EPAREGISTRATIONNUMBER')
                    product_name = text('PRODUCTNAME')
                    if not re.fullmatch(r'\d+-\d+', registration) or not product_name:
                        raise ValueError('Invalid product identity')
                    products.append({'registration': registration, 'name': product_name, 'aliases': sorted(set(value.text.strip() for value in element.findall('ALTBRANDNAMELIST/ALTBRANDNAME/ALTBRANDNAME') if value.text and value.text.strip())), 'registrant': text('COMPANY/COMPANYNAME'), 'signalWord': text('SIGNALWORD'), 'restrictedUse': text('RESTRICTEDUSEPRODUCT'), 'ingredients': formulations.get(registration, [])})
                    element.clear()
            used_codes = {code for product in products for code, _ in product['ingredients']}
            if len(products) < 10000 or len({product['registration'] for product in products}) != len(products):
                raise ValueError('Incomplete or duplicate product data')
            output = {'source': SOURCE, 'download': DOWNLOAD, 'dictionary': DICTIONARY, 'snapshotDate': f'{year}-{month}-{day}', 'retrievedDate': datetime.now(timezone.utc).date().isoformat(), 'archiveSha256': hashlib.sha256(archive.read_bytes()).hexdigest(), 'tables': {table: {key: value for key, value in item.items() if key != 'lines'} for table, item in table_files.items()}, 'scope': 'Active Section 3 products only; not cancelled products, Section 24(c), or distributor registrations. Missing formulation entries are unknown, not ingredient-free. Null percentages were outside 0–100 in the source and are not usable.', 'chemicals': {code: chemicals[code] for code in sorted(used_codes) if code in chemicals}, 'products': products}
            target = ROOT / 'public/data/epa-ppis.json'
            target.parent.mkdir(exist_ok=True, parents=True)
            target.write_text(json.dumps(output, separators=(',', ':')), encoding='utf-8')
            print(f'Wrote {len(products)} active products from {name}')

if __name__ == '__main__':
    main()
