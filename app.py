from flask import Flask, render_template, request, jsonify
import json
import os
import pandas as pd

base_dir = os.path.dirname(os.path.abspath(__file__))

app = Flask(__name__,
            template_folder=os.path.join(base_dir, 'templates'),
            static_folder=os.path.join(base_dir, 'static'))

# File Paths for Default Events
TECH_FILE = os.path.join(base_dir, "Tech_Conf.txt")
SPORTS_FILE = os.path.join(base_dir, "participants.txt")
ART_FILE = os.path.join(base_dir, "art_workshop_participants.csv")

# System Config Files
CUSTOM_EVENTS_FILE = os.path.join(base_dir, "events.json")
DISABLED_EVENTS_FILE = os.path.join(base_dir, "disabled_events.json")


def load_json_file(filename):
    if os.path.exists(filename):
        try:
            with open(filename, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception:
            return []
    return []


def save_json_file(filename, data):
    with open(filename, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=4)


# Helper function to generate clean filenames
def get_safe_filename(event_name):
    clean_name = "".join([c if c.isalnum() else "_" for c in event_name])
    return f"{clean_name}.txt"


# HTML Routes
@app.route('/')
def home():
    return render_template('index.html')


@app.route('/register')
def register_page():
    return render_template('register.html')


@app.route('/manager')
def manager_page():
    return render_template('manager.html')


# API Endpoints
@app.route('/api/events', methods=['GET'])
def get_events():
    default_events = [
        {"id": "tech", "name": "Technical Event", "price": "Free / Custom"},
        {"id": "sports", "name": "Sports Event", "price": "Varies by Sport"},
        {"id": "art", "name": "Art Event", "price": "Requires Payment"}
    ]
    disabled = load_json_file(DISABLED_EVENTS_FILE)
    active_defaults = [e for e in default_events if e['name'] not in disabled]
    custom_events = load_json_file(CUSTOM_EVENTS_FILE)

    return jsonify({
        "defaults": active_defaults,
        "custom": custom_events
    })


# Registrations
@app.route('/api/register/tech', methods=['POST'])
def register_tech():
    data = request.json
    with open(TECH_FILE, "a", encoding="utf-8") as f:
        f.write(json.dumps(data, ensure_ascii=False) + "\n")
    return jsonify({"success": True, "message": "Participant registered for Technical Event!"})


@app.route('/api/register/sports', methods=['POST'])
def register_sports():
    data = request.json
    line = f"{data['name']},{data['age']},{data['user_id']},{data['phone']},{data['sport']},{data['paid']},{data['amount']}\n"
    with open(SPORTS_FILE, "a", encoding="utf-8") as f:
        f.write(line)
    return jsonify({"success": True, "message": "Participant registered for Sports Event!"})


@app.route('/api/register/art', methods=['POST'])
def register_art():
    data = request.json
    file_exists = os.path.exists(ART_FILE)
    df_new = pd.DataFrame([data])
    df_new.to_csv(ART_FILE, mode='a', header=not file_exists, index=False)
    return jsonify({"success": True, "message": "Participant registered for Art Event!"})


@app.route('/api/register/custom', methods=['POST'])
def register_custom():
    data = request.json
    event_name = data.get('event')

    # إنشاء ملف منفصل باسم الايفينت
    filename = get_safe_filename(event_name)
    event_file_path = os.path.join(base_dir, filename)

    with open(event_file_path, "a", encoding="utf-8") as f:
        f.write(json.dumps(data, ensure_ascii=False) + "\n")

    return jsonify({"success": True, "message": f"Registered successfully for {event_name}!"})


# Manager Management APIs
@app.route('/api/manager/add-event', methods=['POST'])
def add_event():
    data = request.json
    events = load_json_file(CUSTOM_EVENTS_FILE)
    events.append(data)
    save_json_file(CUSTOM_EVENTS_FILE, events)
    return jsonify({"success": True, "message": "Event added successfully!"})


@app.route('/api/manager/delete-event', methods=['POST'])
def delete_event():
    data = request.json
    event_name = data.get('name')
    event_type = data.get('type')

    if event_type == 'default':
        disabled = load_json_file(DISABLED_EVENTS_FILE)
        if event_name not in disabled:
            disabled.append(event_name)
            save_json_file(DISABLED_EVENTS_FILE, disabled)
    else:
        events = load_json_file(CUSTOM_EVENTS_FILE)
        events = [e for e in events if e['name'] != event_name]
        save_json_file(CUSTOM_EVENTS_FILE, events)

    return jsonify({"success": True, "message": "Event deleted successfully!"})


# Manager Data API (قراءة كل ملفات الايفينتات كلاً في ملف منفصل)
@app.route('/api/manager/data', methods=['GET'])
def get_manager_data():
    files_data = {}

    # 1. Tech Event File
    files_data['Tech_Conf.txt'] = []
    if os.path.exists(TECH_FILE):
        with open(TECH_FILE, 'r', encoding='utf-8') as f:
            files_data['Tech_Conf.txt'] = [json.loads(line) for line in f if line.strip()]

    # 2. Art Event File (CSV)
    files_data['art_workshop_participants.csv'] = []
    if os.path.exists(ART_FILE):
        try:
            df = pd.read_csv(ART_FILE)
            files_data['art_workshop_participants.csv'] = df.to_dict(orient='records')
        except Exception:
            pass

    # 3. Sports Event File
    files_data['participants.txt'] = []
    if os.path.exists(SPORTS_FILE):
        with open(SPORTS_FILE, 'r', encoding='utf-8') as f:
            for line in f:
                if line.strip():
                    parts = line.strip().split(',')
                    if len(parts) == 7:
                        files_data['participants.txt'].append({
                            "Name": parts[0], "Age": parts[1], "ID": parts[2],
                            "Phone": parts[3], "Sport": parts[4], "Paid": parts[5], "Amount": parts[6]
                        })

    # 4. Custom Dynamic Events (ملف منفصل لكل ايفينت مخصص)
    custom_events = load_json_file(CUSTOM_EVENTS_FILE)
    for ev in custom_events:
        event_name = ev.get('name')
        filename = get_safe_filename(event_name)
        file_path = os.path.join(base_dir, filename)

        files_data[filename] = []
        if os.path.exists(file_path):
            with open(file_path, 'r', encoding='utf-8') as f:
                files_data[filename] = [json.loads(line) for line in f if line.strip()]

    return jsonify(files_data)


if __name__ == '__main__':
    app.run(debug=True)