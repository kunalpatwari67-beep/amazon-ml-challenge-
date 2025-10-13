# SmartPrice Frontend

A professional React frontend for SmartPrice AI, designed for uploading datasets, previewing samples, adjusting model settings, and generating price predictions for products.

## Features

- Upload train.csv and test.csv datasets
- Preview sample rows in a scrollable table
- Adjust model settings (text/image features, backbone, epochs, ensemble)
- Start training or generate predictions
- Export test_out.csv with predictions
- Responsive design with clean, professional UI
- Built with React, Tailwind CSS, and Framer Motion

## Tech Stack

- React 18
- Tailwind CSS for styling
- Framer Motion for animations
- PapaParse for CSV parsing
- Axios for API calls

## Setup

1. Navigate to the project directory:
   ```bash
   cd smartprice-frontend
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Start the development server:
   ```bash
   npm start
   ```

4. Open [http://localhost:3000](http://localhost:3000) to view it in the browser.

## Environment Variables

Create a `.env` file in the root directory with:

```
REACT_APP_API_BASE=http://localhost:8080
```

## API Endpoints

The frontend expects the following API endpoints:

- `POST /api/train` - Submit train.csv and settings for model training
- `POST /api/predict` - Submit test.csv for price predictions (returns CSV download)

## Project Structure

```
smartprice-frontend/
├── public/
│   └── index.html
├── src/
│   ├── App.js          # Main application component
│   ├── index.js        # Entry point
│   └── index.css       # Global styles with Tailwind
├── package.json
├── tailwind.config.js
└── README.md
```

## Usage

1. Upload train.csv (with price column) and test.csv (without price).
2. Preview the first 10 rows of the uploaded CSV in the table.
3. Adjust model settings in the right panel (checkboxes, dropdown, slider).
4. Click "Start Training" to train the model with train.csv.
5. Click "Generate Predictions (demo)" to get predictions for test.csv and download test_out.csv.
6. Use "Export test_out.csv" to download the predictions.

## Quick Tips

- Ensure CSV files have columns like sample_id, catalog_content, image_link, and price (for train).
- Images may be blocked by CORS; prefer server-side loading.
- Expected endpoints: /api/train, /api/predict (POST).

## License

This project is licensed under the MIT License.
