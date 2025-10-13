import React from 'react';
import BatchUpload from './BatchUpload';

function App() {
  return (
    <div className="min-h-screen bg-gray-50 font-sans">
      {/* Header */}
      <header className="bg-gradient-to-r from-purple-500 to-blue-500 text-white py-6">
        <div className="max-w-7xl mx-auto px-4">
          <h1 className="text-3xl font-bold">Smart Pricing Frontend</h1>
          <p className="text-lg">AI-based Product Price Prediction Tool</p>
        </div>
      </header>

      {/* Main Container */}
      <main className="max-w-7xl mx-auto px-4 py-8">
        <BatchUpload />
      </main>
    </div>
  );
}

export default App;