import importlib.util
import pathlib
import sys

HERE = pathlib.Path(__file__).parent.parent
APP_PATH = HERE / "backend" / "app.py"

def load_app_from_path(path):
    spec = importlib.util.spec_from_file_location("backend_app_for_inspect", str(path))
    module = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = module
    spec.loader.exec_module(module)
    return getattr(module, "app")

def print_routes():
    app = load_app_from_path(APP_PATH)
    rules = sorted([f"{r.rule} -> {','.join(sorted(r.methods))}" for r in app.url_map.iter_rules()])
    print("Registered routes:")
    for r in rules:
        print(r)

if __name__ == "__main__":
    print_routes()





