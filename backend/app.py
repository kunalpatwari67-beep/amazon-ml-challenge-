from flask import Flask, send_from_directory
from routes.api import api_bp
import os

app = Flask(__name__, static_folder='../smartprice-frontend/build', static_url_path='')

app.register_blueprint(api_bp, url_prefix='/api')

@app.route('/')
def serve():
    return send_from_directory(app.static_folder, 'index.html')

@app.route('/<path:path>')
def static_proxy(path):
    return send_from_directory(app.static_folder, path)

if __name__ == '__main__':
    # Disable Flask's auto-reloader to prevent duplicate logs/processes in debug mode
    app.run(debug=True, port=5000, use_reloader=False)
