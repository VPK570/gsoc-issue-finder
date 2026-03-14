#!/bin/bash
# GSoC Issue Finder - Start both backend and frontend dev servers

echo "🔍 GSoC Issue Finder"
echo "─────────────────────"

# Check Python
if ! command -v python3 &>/dev/null; then
  echo "❌ python3 not found"
  exit 1
fi

# Check Node
if ! command -v npm &>/dev/null; then
  echo "❌ npm not found"
  exit 1
fi

# Install backend deps if needed
cd backend
if [ ! -d "venv" ]; then
  echo "📦 Creating Python venv..."
  python3 -m venv venv
fi
source venv/bin/activate
pip install -q -r requirements.txt
echo "✅ Backend dependencies ready"

# Start Flask in background
echo "🚀 Starting Flask on http://localhost:5000"
python app.py &
FLASK_PID=$!

# Install frontend deps if needed
cd ../frontend
if [ ! -d "node_modules" ]; then
  echo "📦 Installing frontend dependencies..."
  npm install -q
fi

echo "🚀 Starting Vite on http://localhost:5173"
echo "─────────────────────"
echo "  App: http://localhost:5173"
echo "  API: http://localhost:5000"
echo "─────────────────────"
echo "Press Ctrl+C to stop both servers"

# Trap Ctrl+C and kill both
trap "kill $FLASK_PID 2>/dev/null; exit" INT TERM

npm run dev

# Cleanup
kill $FLASK_PID 2>/dev/null
