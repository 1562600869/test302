#!/usr/bin/env python3
import json
import os
import uuid
import time
from http.server import HTTPServer, BaseHTTPRequestHandler
from urllib.parse import urlparse, parse_qs

DATA_DIR = os.path.join(os.path.dirname(__file__), 'data')
os.makedirs(DATA_DIR, exist_ok=True)

LEADERBOARD_FILE = os.path.join(DATA_DIR, 'leaderboard.json')
SAVES_FILE = os.path.join(DATA_DIR, 'saves.json')
SHARES_FILE = os.path.join(DATA_DIR, 'shares.json')

def init_json_file(filepath, default_data):
    if not os.path.exists(filepath):
        with open(filepath, 'w') as f:
            json.dump(default_data, f)

def load_json(filepath):
    with open(filepath, 'r') as f:
        return json.load(f)

def save_json(filepath, data):
    with open(filepath, 'w') as f:
        json.dump(data, f, indent=2)

init_json_file(LEADERBOARD_FILE, {str(i): [] for i in range(4, 9)})
init_json_file(SAVES_FILE, {})
init_json_file(SHARES_FILE, {})

class PuzzleHandler(BaseHTTPRequestHandler):
    def send_json(self, data, status=200):
        self.send_response(status)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type')
        self.end_headers()
        self.wfile.write(json.dumps(data).encode())

    def do_OPTIONS(self):
        self.send_response(200)
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type')
        self.end_headers()

    def do_GET(self):
        parsed = urlparse(self.path)
        path = parsed.path

        if path == '/' or path == '':
            self.serve_file('index.html', 'text/html')
        elif path == '/index.html':
            self.serve_file('index.html', 'text/html')
        elif path == '/style.css':
            self.serve_file('style.css', 'text/css')
        elif path == '/app.js':
            self.serve_file('app.js', 'application/javascript')
        elif path == '/share.html':
            self.serve_file('share.html', 'text/html')
        elif path.startswith('/share/'):
            self.serve_file('share.html', 'text/html')
        elif path == '/api/load':
            self.handle_load()
        elif path == '/api/leaderboard':
            self.handle_get_leaderboard(parsed.query)
        elif path.startswith('/api/share/'):
            share_id = path.split('/')[-1]
            self.handle_get_share(share_id)
        else:
            self.send_json({'success': False, 'error': 'Not found'}, 404)

    def serve_file(self, filename, content_type):
        filepath = os.path.join(os.path.dirname(__file__), filename)
        if os.path.exists(filepath):
            self.send_response(200)
            self.send_header('Content-Type', content_type)
            self.end_headers()
            with open(filepath, 'rb') as f:
                self.wfile.write(f.read())
        else:
            self.send_response(404)
            self.end_headers()

    def do_POST(self):
        parsed = urlparse(self.path)
        path = parsed.path
        
        content_length = int(self.headers.get('Content-Length', 0))
        body = self.rfile.read(content_length)
        
        try:
            data = json.loads(body) if body else {}
        except:
            data = {}

        if path == '/api/generate':
            self.handle_generate(data)
        elif path == '/api/save':
            self.handle_save(data)
        elif path == '/api/leaderboard':
            self.handle_post_leaderboard(data)
        elif path == '/api/share':
            self.handle_post_share(data)
        else:
            self.send_json({'success': False, 'error': 'Not found'}, 404)

    def handle_generate(self, data):
        image_url = data.get('imageUrl', '')
        difficulty = int(data.get('difficulty', 4))
        
        if not image_url:
            self.send_json({'success': False, 'error': 'Image URL required'})
            return
        
        puzzle_id = str(uuid.uuid4())[:8]
        pieces = []
        
        for i in range(difficulty * difficulty):
            pieces.append({
                'id': i,
                'originalX': i % difficulty,
                'originalY': i // difficulty,
                'currentPos': i
            })
        
        self.send_json({
            'success': True,
            'puzzleId': puzzle_id,
            'pieces': pieces
        })

    def handle_save(self, data):
        saves = load_json(SAVES_FILE)
        save_id = str(uuid.uuid4())[:8]
        data['timestamp'] = int(time.time())
        saves['latest'] = data
        save_json(SAVES_FILE, saves)
        self.send_json({'success': True, 'saveId': save_id})

    def handle_load(self):
        saves = load_json(SAVES_FILE)
        if 'latest' in saves:
            self.send_json({'success': True, 'data': saves['latest']})
        else:
            self.send_json({'success': False, 'error': 'No save found'})

    def handle_get_leaderboard(self, query):
        params = parse_qs(query)
        difficulty = params.get('difficulty', ['4'])[0]
        leaderboard = load_json(LEADERBOARD_FILE)
        entries = leaderboard.get(difficulty, [])
        filtered_entries = [
            entry for entry in entries
            if entry.get('completion_time') is not None and entry.get('status') == 'completed'
        ]
        entries_sorted = sorted(filtered_entries, key=lambda x: x['time'])[:10]
        for i, entry in enumerate(entries_sorted):
            entry['rank'] = i + 1
        self.send_json({'success': True, 'leaderboard': entries_sorted})

    def handle_post_leaderboard(self, data):
        difficulty = str(data.get('difficulty', 4))
        leaderboard = load_json(LEADERBOARD_FILE)
        
        if difficulty not in leaderboard:
            leaderboard[difficulty] = []
        
        entry = {
            'time': data.get('time', 0),
            'imageUrl': data.get('imageUrl', ''),
            'timestamp': int(time.time()),
            'status': 'completed',
            'completion_time': int(time.time())
        }
        leaderboard[difficulty].append(entry)
        leaderboard[difficulty] = sorted(leaderboard[difficulty], key=lambda x: x['time'])[:10]
        rank = leaderboard[difficulty].index(entry) + 1
        save_json(LEADERBOARD_FILE, leaderboard)
        self.send_json({'success': True, 'rank': rank})

    def handle_post_share(self, data):
        shares = load_json(SHARES_FILE)
        share_id = str(uuid.uuid4())[:8]
        shares[share_id] = {
            'time': data.get('time', 0),
            'difficulty': data.get('difficulty', 4),
            'imageUrl': data.get('imageUrl', ''),
            'timestamp': int(time.time())
        }
        save_json(SHARES_FILE, shares)
        self.send_json({'success': True, 'shareId': share_id})

    def handle_get_share(self, share_id):
        shares = load_json(SHARES_FILE)
        if share_id in shares:
            self.send_json({'success': True, 'data': shares[share_id]})
        else:
            self.send_json({'success': False, 'error': 'Share not found'}, 404)

    def log_message(self, format, *args):
        pass

if __name__ == '__main__':
    server = HTTPServer(('localhost', 8080), PuzzleHandler)
    print('Server running at http://localhost:8080/')
    server.serve_forever()
