import os
import pickle

try:
    import lightgbm as lgb  # ensure import works
except Exception as e:
    print("LightGBM import failed:", e)

# Fallback import for bundles saved with cloudpickle
try:
    import cloudpickle as cp
except Exception:
    cp = None

MODEL_PATH = os.path.join(os.path.dirname(__file__), 'model_bundle_cloudpickle.pkl')
print('Bundle exists:', os.path.exists(MODEL_PATH), MODEL_PATH)

obj = None
try:
    with open(MODEL_PATH, 'rb') as f:
        obj = pickle.load(f)
    print('Loaded with pickle:', type(obj))
except Exception as e:
    print('Pickle load failed:', e)
    if cp is None:
        raise
    with open(MODEL_PATH, 'rb') as f:
        obj = cp.load(f)
    print('Loaded with cloudpickle:', type(obj))

print('Model loaded successfully ✅')