"""Compile the supplied ONNX forest and calculate descriptors; no retraining or label leakage.

python scripts/build_bee_model.py --features-csv /path/to/test_noSMILES_featurized.csv
Generated files are committed so Cloudflare needs neither Python nor a native ONNX runtime.
"""
import argparse
import csv
import hashlib
import json
import math
from pathlib import Path

import numpy as np
import onnx
import onnxruntime as ort
from rdkit import Chem, rdBase
from rdkit.Chem import Descriptors

ROOT = Path(__file__).resolve().parents[1]
DEST = ROOT / 'models/bee-toxicity'
ROLES = ['herbicide', 'fungicide', 'insecticide', 'other_agrochemical']
EXPOSURES = ['Contact', 'Oral', 'Other']


def write_json(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, separators=(',', ':'), allow_nan=False) + '\n')


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--features-csv', type=Path, required=True)
    args = parser.parse_args()
    with args.features_csv.open(newline='') as file:
        reader = csv.DictReader(file)
        features = [key for key in reader.fieldnames if key != 'label']
        rows = list(reader)
    assert len(features) == 212 and len(set(features)) == 212
    assert 'label' not in features
    ppdb_levels = sorted({int(row['ppdb_level']) for row in rows})
    assert ppdb_levels == [0, 1, 2]
    model_bytes = (DEST / 'model.onnx').read_bytes()
    model = onnx.load_model_from_string(model_bytes)
    onnx.checker.check_model(model)
    assert [(node.domain, node.op_type) for node in model.graph.node] == [('ai.onnx.ml', 'TreeEnsembleClassifier'), ('', 'Cast'), ('ai.onnx.ml', 'ZipMap')]
    inp = model.graph.input[0]
    assert inp.name == 'float_input' and inp.type.tensor_type.elem_type == 1
    assert inp.type.tensor_type.shape.dim[1].dim_value == len(features)
    attrs = {attr.name: onnx.helper.get_attribute_value(attr) for attr in model.graph.node[0].attribute}
    assert attrs['classlabels_int64s'] == [0, 1]
    assert set(attrs['class_ids']) == {0}  # ONNX's binary single-score convention.
    assert attrs['post_transform'] == b'NONE' and not attrs.get('base_values')
    assert not any(attrs.get('nodes_missing_value_tracks_true', []))
    assert set(attrs['nodes_modes']) == {b'LEAF', b'BRANCH_LEQ'}
    assert all(value >= 0 for value in attrs['class_weights'])
    ids = list(zip(attrs['nodes_treeids'], attrs['nodes_nodeids']))
    positions = {key: index for index, key in enumerate(ids)}
    assert len(positions) == len(ids)
    weights = dict(zip(zip(attrs['class_treeids'], attrs['class_nodeids']), attrs['class_weights']))
    assert len(weights) == len(attrs['class_weights'])
    roots = [positions[(tree, 0)] for tree in sorted(set(attrs['nodes_treeids']))]
    nodes = []
    for i, (tree, node) in enumerate(ids):
        if attrs['nodes_modes'][i] == b'LEAF':
            nodes.append([-1, weights[(tree, node)], -1, -1])
        else:
            feature = attrs['nodes_featureids'][i]
            assert 0 <= feature < len(features)
            nodes.append([feature, attrs['nodes_values'][i], positions[(tree, attrs['nodes_truenodeids'][i])], positions[(tree, attrs['nodes_falsenodeids'][i])]])

    def predict(values):
        score = np.float32(0)
        for root in roots:
            at = root
            for _ in range(len(nodes)):
                feature, threshold, yes, no = nodes[at]
                if feature < 0:
                    score = np.float32(score + threshold)
                    break
                at = yes if values[feature] <= threshold else no
            else:
                raise ValueError('Tree cycle')
        return int(score > .5), float(score)

    matrix = np.array([[float(row[key]) for key in features] for row in rows], dtype=np.float32)
    assert np.isfinite(matrix).all()
    # Add threshold-adjacent vectors to check float32 conversion and <= branching.
    edge_vectors = []
    for node in [item for item in nodes if item[0] >= 0][:20]:
        for direction in [np.float32(-np.inf), np.float32(np.inf)]:
            value = matrix[0].copy()
            value[node[0]] = np.nextafter(np.float32(node[1]), direction)
            edge_vectors.append(value)
    matrix = np.vstack([matrix, *edge_vectors])
    ort.disable_telemetry_events()
    options = ort.SessionOptions()
    options.intra_op_num_threads = 1
    options.inter_op_num_threads = 1
    session = ort.InferenceSession(model_bytes, options, providers=['CPUExecutionProvider'])
    labels, probabilities = session.run(None, {'float_input': matrix})
    for vector, label, probability in zip(matrix, labels, probabilities):
        predicted, score = predict(vector)
        assert predicted == int(label)
        assert abs(score - probability[1]) < 3e-6

    sha = hashlib.sha256(model_bytes).hexdigest()
    write_json(DEST / 'compiled.json', {'format': 1, 'sha256': sha, 'inputName': inp.name, 'featureNames': features, 'classLabels': [0, 1], 'toxicClass': 1, 'ppdbLevels': ppdb_levels, 'exposures': EXPOSURES, 'roots': roots, 'nodes': nodes})
    descriptors = [key for key in features if key not in ROLES + ['ppdb_level'] and not key.startswith('toxicity_type_')]
    assert len(descriptors) == 204 and all(hasattr(Descriptors, key) for key in descriptors)
    compounds = json.loads((DEST / 'compounds.json').read_text())
    catalog = []
    for compound in compounds:
        molecule = Chem.MolFromSmiles(compound['smiles'])
        assert molecule is not None and len(Chem.GetMolFrags(molecule)) == 1
        values = {key: float(getattr(Descriptors, key)(molecule)) for key in descriptors}
        assert all(math.isfinite(value) for value in values.values())
        values.update({role: int(compound['role'] == role) for role in ROLES})
        assert len(values) == 208
        catalog.append({**compound, 'source': f"https://pubchem.ncbi.nlm.nih.gov/compound/{compound['pubchemId']}", 'features': values})
    write_json(DEST / 'catalog.json', {'rdkitVersion': rdBase.rdkitVersion, 'sourceDate': '2026-10-14', 'descriptorNames': descriptors, 'compounds': catalog})
    write_json(ROOT / 'tests/fixtures/bee-model.json', {'sha256': sha, 'cases': [{'input': vector.tolist(), 'label': int(label), 'toxicProbability': probability[1]} for vector, label, probability in zip(matrix, labels, probabilities)]})
    print(f'Compiled {len(roots)} trees, {len(features)} features, {len(catalog)} compounds. Parity passed on {len(matrix)} vectors ({len(rows)} supplied rows plus threshold edges).')


if __name__ == '__main__':
    main()
