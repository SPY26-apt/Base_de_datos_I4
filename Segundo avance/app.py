"""Compatibilidad: inicia la version vigente ubicada en web/."""
import runpy
import sys
from pathlib import Path
web = Path(__file__).resolve().parent / 'web'
sys.path.insert(0, str(web))
runpy.run_path(str(web / 'app.py'), run_name='__main__')
