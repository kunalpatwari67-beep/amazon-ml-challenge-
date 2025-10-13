from flask import Blueprint, request, jsonify
import pandas as pd
import os

# Try to import training/prediction from models if present (fallback)
try:
    from models.model import train_model, predict_prices  # type: ignore
except Exception:
    train_model = None
    predict_prices = None

api_bp = Blueprint('api', __name__)

@api_bp.route('/train', methods=['POST'])
def train():
    # Accept a train CSV and optional settings; build TF-IDF + LightGBM model
    if 'file' not in request.files:
        return jsonify({'error': 'No file provided'}), 400
    file = request.files['file']
    settings_raw = request.form.get('settings')

    try:
        settings = {}
        if settings_raw:
            import json
            settings = json.loads(settings_raw)

        # Read CSV
        df = pd.read_csv(file)
        if df.empty:
            return jsonify({'error': 'Training CSV is empty'}), 400

        # Detect text/content and target columns
        candidate_text = ['catalog_content', 'content', 'description', 'title', 'name', 'text']
        text_col = next((c for c in candidate_text if c in df.columns), None)
        if not text_col:
            return jsonify({'error': 'Missing text column in training CSV. Expected one of: catalog_content, content, description, title, name, text'}), 400

        candidate_target = ['price', 'target', 'label']
        target_col = next((c for c in candidate_target if c in df.columns), None)
        if not target_col:
            return jsonify({'error': 'Missing target/price column in training CSV. Expected one of: price, target, label'}), 400

        # Prepare features
        Xtext = df[text_col].astype(str).fillna('').values
        y = pd.to_numeric(df[target_col], errors='coerce')
        df_non_null = pd.DataFrame({'text': Xtext, 'y': y}).dropna()
        if df_non_null.empty:
            return jsonify({'error': 'No valid rows after cleaning training data'}), 400

        # Model configuration
        max_features = int(settings.get('max_features', 5000))
        n_estimators = int(settings.get('n_estimators', 200))
        learning_rate = float(settings.get('learning_rate', 0.1))

        # Build vectorizer and model
        from sklearn.feature_extraction.text import TfidfVectorizer
        from lightgbm import LGBMRegressor

        tfidf = TfidfVectorizer(max_features=max_features)
        X = tfidf.fit_transform(df_non_null['text'])
        model = LGBMRegressor(
            n_estimators=n_estimators,
            learning_rate=learning_rate,
            random_state=42
        )
        model.fit(X, df_non_null['y'])

        # Save bundle to backend root
        bundle = {'vectorizer': tfidf, 'model': model, 'text_col': text_col, 'target_col': target_col}
        bundle_path = os.path.join(os.path.dirname(os.path.dirname(__file__)), 'model_bundle_cloudpickle.pkl')
        import pickle as pk
        with open(bundle_path, 'wb') as f:
            pk.dump(bundle, f)

        return jsonify({
            'message': 'Training completed',
            'bundle_path': bundle_path,
            'text_col': text_col,
            'target_col': target_col,
            'rows_used': int(df_non_null.shape[0])
        })
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@api_bp.route('/predict', methods=['POST'])
def predict():
    if 'file' not in request.files:
        return jsonify({'error': 'No file provided'}), 400
    file = request.files['file']

    # Read CSV
    df = pd.read_csv(file)

    # Predict using provided cloudpickle bundle first, fall back to models.model
    try:
        predictions = None

        # Pick a sensible text column if available
        candidate_cols = ['catalog_content', 'content', 'description', 'title', 'name', 'text']
        text_col = next((c for c in candidate_cols if c in df.columns), None)
        if not text_col:
            return jsonify({'error': "Missing text column. Expected one of: catalog_content, content, description, title, name, text"}), 400

        # Prefer cloudpickle bundle in backend root
        bundle_path = os.path.join(os.path.dirname(os.path.dirname(__file__)), 'model_bundle_cloudpickle.pkl')
        if os.path.exists(bundle_path):
            try:
                # Prefer standard pickle for loading the bundle
                import pickle as pk
                with open(bundle_path, 'rb') as f:
                    try:
                        obj = pk.load(f)
                    except Exception:
                        # Fallback to cloudpickle if the bundle requires it
                        import cloudpickle as cp
                        f.seek(0)
                        obj = cp.load(f)

                Xtext = df[text_col].astype(str).fillna('').values

                # Case 1: object exposes direct predict(text)
                if hasattr(obj, 'predict'):
                    try:
                        predictions = obj.predict(Xtext)
                    except Exception:
                        predictions = None

                # Case 2: dict-like with vectorizer + model
                if predictions is None and isinstance(obj, dict):
                    vectorizer = obj.get('vectorizer') or obj.get('tfidf')
                    model = obj.get('model') or obj.get('regressor') or obj.get('booster')
                    if vectorizer is not None and model is not None:
                        try:
                            X = vectorizer.transform(Xtext)
                            predictions = model.predict(X)
                        except Exception:
                            predictions = None

                # Case 3: LightGBM Booster — build TF-IDF features heuristically
                if predictions is None:
                    try:
                        import lightgbm as lgb
                        if isinstance(obj, lgb.Booster):
                            from sklearn.feature_extraction.text import TfidfVectorizer
                            n_feat = obj.num_feature()
                            tfidf = TfidfVectorizer(max_features=n_feat)
                            X = tfidf.fit_transform(Xtext)
                            predictions = obj.predict(X.toarray())
                    except Exception:
                        predictions = None
            except Exception as e:
                predictions = None

        # Fallback to models.model if bundle not usable
        if predictions is None:
            if predict_prices is None:
                return jsonify({'error': 'No usable model found. Ensure model_bundle_cloudpickle.pkl is present or upload a pipeline with vectorizer using /api/upload_model.'}), 500
            predictions = predict_prices(df)
        # Add predictions to df
        df['price'] = predictions
        # Save to CSV (absolute path in backend directory for reliability)
        backend_dir = os.path.dirname(os.path.dirname(__file__))
        output_path = os.path.join(backend_dir, 'test_out.csv')
        df.to_csv(output_path, index=False)
        # Return file
        from flask import send_file
        return send_file(output_path, as_attachment=True)
    except Exception as e:
        return jsonify({'error': str(e)}), 500

# Upload a pre-trained model file (joblib pickle) and place it where the app expects
@api_bp.route('/upload_model', methods=['POST'])
def upload_model():
    if 'file' not in request.files:
        return jsonify({'error': 'No file provided'}), 400
    file = request.files['file']
    # Save to the model bundle path used by the predict endpoint
    try:
        backend_dir = os.path.dirname(os.path.dirname(__file__))
        bundle_path = os.path.join(backend_dir, 'model_bundle_cloudpickle.pkl')
        file.save(bundle_path)

        # Try to validate that the uploaded model can be loaded
        try:
            import pickle as pk
            with open(bundle_path, 'rb') as f:
                try:
                    _obj = pk.load(f)
                except Exception:
                    import cloudpickle as cp
                    f.seek(0)
                    _obj = cp.load(f)
        except Exception as e:
            # Upload succeeded but validation failed — still allow usage, return a warning
            return jsonify({
                'message': 'Model uploaded, validation failed; ensure pickle/cloudpickle compatibility',
                'path': bundle_path,
                'warning': str(e)
            }), 200

        return jsonify({'message': 'Model uploaded successfully', 'path': bundle_path}), 200
    except Exception as e:
        return jsonify({'error': str(e)}), 500
