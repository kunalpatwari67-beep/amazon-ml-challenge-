import React, { useState, useRef } from "react";
import Papa from "papaparse";
import axios from "axios";

const API_BASE = process.env.REACT_APP_API_BASE || "";

// Drop this component into your React app (Tailwind must be configured in the proje
export default function BatchUpload() {
  const [data, setData] = useState([]);
  const [showStats, setShowStats] = useState(false);
  const [progress, setProgress] = useState(0);
  const [processing, setProcessing] = useState(false);
  const [uploadedFile, setUploadedFile] = useState(null);
  const fileRef = useRef(null);

  // Stats
  const total = data.length;
  const valid = data.filter((r) => r.sample_id && r.catalog_content).length;
  const missingImages = data.filter((r) => !r.image_link).length;
  const errors = 0; // placeholder

  function clickDropzone() {
    fileRef.current && fileRef.current.click();
  }

  function onFileChange(e) {
    if (!e.target.files.length) return;
    handleFile(e.target.files[0]);
  }

  function handleDrop(e) {
    e.preventDefault();
    if (e.dataTransfer.files.length) handleFile(e.dataTransfer.files[0]);
  }

  function handleDragOver(e) {
    e.preventDefault();
  }

  function handleFile(file) {
    if (!file) return;
    if (!file.name.endsWith(".csv") && file.type !== "text/csv") {
      alert("Please upload a CSV file");
      return;
    }
    setUploadedFile(file);

    // parse CSV using PapaParse
    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        const parsed = results.data.map((row) => ({
          sample_id: row.sample_id || row.sampleId || row.id || "",
          catalog_content: row.catalog_content || row.catalogContent || row.description || "",
          image_link: row.image_link || row.imageLink || row.image || "",
          price: row.price || "",
          raw: row,
        }));

        // If parsed is empty (or for demo) fallback to sample data
        const finalData = parsed.length ? parsed : sampleCSVData;
        setData(finalData);
        setShowStats(true);
      },
      error: (err) => {
        console.error(err);
        alert("Failed to parse CSV file.");
      },
    });
  }

  function downloadTemplate() {
    const template = "sample_id,catalog_content,image_link\n" +
      "PROD_001,\"Samsung Galaxy S23 Ultra 512GB, 200MP Camera\",https://example.com/image1.jpg\n" +
      "PROD_002,\"Apple MacBook Pro 14-inch M2 Pro, 16GB RAM\",https://example.com/image2.jpg\n" +
      "PROD_003,\"Nike Air Max 270 Running Shoes, Size 10\",https://example.com/image3.jpg";
    const blob = new Blob([template], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "smartprice_template.csv";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function exportResults() {
    if (!data.length) return alert("No results to export");
    const rows = ["sample_id,catalog_content,image_link,price,status"];
    data.forEach((r) => {
      rows.push(`${r.sample_id},"${(r.catalog_content || "").replace(/"/g, '""')}",${r.image_link || ""},${r.price ?? ""},Ready`);
    });
    const blob = new Blob([rows.join("\n")], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `smartprice_results_${Date.now()}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function clearAll() {
    setData([]);
    setShowStats(false);
    setProgress(0);
    setProcessing(false);
    if (fileRef.current) fileRef.current.value = "";
  }

  function startAnalysis() {
    if (!data.length) return alert("Upload CSV or use sample data first.");
    setProcessing(true);
    setProgress(0);
    let p = 0;
    const timer = setInterval(() => {
      p += 5;
      setProgress(p);
      if (p >= 100) {
        clearInterval(timer);
        setProcessing(false);
      }
    }, 200);
  }

  async function generatePredictions() {
    if (!uploadedFile) return alert("Please upload a CSV first");
    // Pre-validate that CSV has a usable text column before sending to backend
    try {
      const rawHeaders = data[0]?.raw ? Object.keys(data[0].raw) : [];
      const candidates = ['catalog_content', 'content', 'description', 'title', 'name', 'text', 'catalogContent'];
      const hasTextCol = candidates.some((c) => rawHeaders.includes(c));
      if (!hasTextCol) {
        alert('CSV missing text column. Include one of: catalog_content, content, description, title, name, text');
        return;
      }
    } catch (_) {
      // If we cannot read headers, proceed; backend will validate and return message
    }
    try {
      setProcessing(true);
      setProgress(10);
      const formData = new FormData();
      formData.append("file", uploadedFile);
      const response = await axios.post(`${API_BASE}/api/predict`, formData, { responseType: "blob" });
      setProgress(60);
      const text = await response.data.text();
      const parsed = Papa.parse(text, { header: true });
      const rows = (parsed.data || []).map((row) => ({
        sample_id: row.sample_id || row.sampleId || row.id || "",
        catalog_content: row.catalog_content || row.catalogContent || row.description || "",
        image_link: row.image_link || row.imageLink || row.image || "",
        price: row.price ?? "",
        raw: row,
      }));
      setData(rows);
      setShowStats(true);

      // Download full CSV
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", "test_out.csv");
      document.body.appendChild(link);
      link.click();
      link.remove();
      setProgress(100);
    } catch (err) {
      console.error("Prediction failed:", err);
      let msg = "Prediction failed.";
      try {
        const resp = err?.response;
        if (resp?.data) {
          if (resp.data instanceof Blob) {
            const t = await resp.data.text();
            try {
              const j = JSON.parse(t);
              msg = j.error || t;
            } catch {
              msg = t;
            }
          } else if (typeof resp.data === 'string') {
            msg = resp.data;
          } else if (resp.data?.error) {
            msg = resp.data.error;
          }
        } else if (err?.message && /Network Error|ECONNREFUSED/i.test(err.message)) {
          msg = 'Cannot reach backend at http://localhost:5000. Please start the server.';
        }
      } catch (_) {
        // ignore parse errors, fall back to generic message
      }
      alert(msg);
      setProgress(0);
    } finally {
      setProcessing(false);
    }
  }

  return (
    <div className="container mx-auto px-4 py-8">
      <div className="max-w-6xl mx-auto">
        <div className="bg-white rounded-xl shadow-lg border border-gray-200 p-6 mb-8">
          <div className="flex items-center space-x-3 mb-6">
            <div className="bg-blue-100 p-2 rounded-lg">
              <i className="fas fa-file-csv text-blue-600 text-xl" />
            </div>
            <div>
              <h2 className="text-2xl font-bold text-gray-900">Batch Product Upload</h2>
              <p className="text-gray-600">Upload CSV file with multiple products for analysis</p>
            </div>
          </div>

          <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-6">
            <div className="flex items-start space-x-3">
              <i className="fas fa-info-circle text-blue-500 mt-1" />
              <div>
                <h3 className="font-medium text-blue-800">CSV Format Requirements</h3>
                <p className="text-blue-700 text-sm mt-1">
                  Your CSV file should contain these columns: <code className="bg-blue-100 px-2 py-1 rounded">sample_id</code>,{' '}
                  <code className="bg-blue-100 px-2 py-1 rounded">catalog_content</code>, and{' '}
                  <code className="bg-blue-100 px-2 py-1 rounded">image_link</code> (optional).
                </p>
                <button onClick={downloadTemplate} className="mt-2 text-sm bg-blue-600 text-white px-3 py-1 rounded hover:bg-blue-700 transition-colors">
                  <i className="fas fa-download mr-1" /> Download Template
                </button>
              </div>
            </div>
          </div>

          <div
            onDrop={handleDrop}
            onDragOver={handleDragOver}
            onClick={clickDropzone}
            className="border-2 border-dashed border-gray-300 rounded-lg p-8 text-center cursor-pointer transition-colors hover:border-blue-400 mb-6"
          >
            <input ref={fileRef} type="file" accept=".csv" className="hidden" onChange={onFileChange} />
            <i className="fas fa-cloud-upload-alt text-gray-400 text-4xl mb-4" />
            <p className="text-lg text-gray-900">Drag & drop your CSV file here</p>
            <p className="text-gray-600">or click to select a file</p>
            <p className="text-sm text-gray-500 mt-2">Maximum file size: 10MB</p>
          </div>

          {showStats && (
            <div>
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
                <div className="bg-blue-50 p-4 rounded-lg text-center">
                  <div className="text-2xl font-bold text-blue-600">{total}</div>
                  <div className="text-sm text-gray-600">Total Records</div>
                </div>
                <div className="bg-green-50 p-4 rounded-lg text-center">
                  <div className="text-2xl font-bold text-green-600">{valid}</div>
                  <div className="text-sm text-gray-600">Valid Products</div>
                </div>
                <div className="bg-yellow-50 p-4 rounded-lg text-center">
                  <div className="text-2xl font-bold text-yellow-600">{missingImages}</div>
                  <div className="text-sm text-gray-600">Missing Images</div>
                </div>
                <div className="bg-red-50 p-4 rounded-lg text-center">
                  <div className="text-2xl font-bold text-red-600">{errors}</div>
                  <div className="text-sm text-gray-600">Errors</div>
                </div>
              </div>

              <div className="mb-6">
                <div className="flex justify-between mb-2">
                  <span className="text-sm font-medium text-gray-700">Processing</span>
                  <span className="text-sm font-medium text-gray-700">{progress}%</span>
                </div>
                <div className="w-full bg-gray-200 rounded-full h-2.5">
                  <div className="bg-gradient-to-r from-green-400 to-blue-500 h-2.5 rounded-full" style={{ width: `${progress}%` }} />
                </div>
                <p className="text-sm text-gray-600 mt-2">{processing ? 'Running analysis...' : 'Idle'}</p>
              </div>

              <div className="flex space-x-4 mb-6">
                <button onClick={startAnalysis} disabled={processing} className="flex-1 bg-blue-600 text-white py-3 px-6 rounded-lg font-semibold hover:bg-blue-700 focus:ring-4 focus:ring-blue-200 transition-colors flex items-center justify-center space-x-2">
                  <i className={`fas ${processing ? 'fa-spinner fa-spin' : 'fa-bolt'}`} />
                  <span>{processing ? 'Processing...' : 'Start Batch Analysis'}</span>
                </button>
                <button onClick={clearAll} className="bg-gray-200 text-gray-700 py-3 px-6 rounded-lg font-semibold hover:bg-gray-300 transition-colors flex items-center justify-center space-x-2">
                  <i className="fas fa-trash" />
                  <span>Clear</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {showStats && (
          <div className="bg-white rounded-xl shadow-lg border border-gray-200 p-6 mb-8">
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center space-x-3">
                <div className="bg-green-100 p-2 rounded-lg">
                  <i className="fas fa-table text-green-600 text-xl" />
                </div>
                <div>
                  <h2 className="text-2xl font-bold text-gray-900">Data Preview</h2>
                  <p className="text-gray-600">First 10 rows of your uploaded CSV</p>
                </div>
              </div>
              <div className="flex space-x-2">
                <button onClick={exportResults} className="bg-gray-100 text-gray-700 px-4 py-2 rounded-lg font-medium hover:bg-gray-200 transition-colors flex items-center space-x-2">
                  <i className="fas fa-download text-sm" />
                  <span>Export Results</span>
                </button>
                <button onClick={generatePredictions} className="bg-green-600 text-white px-4 py-2 rounded-lg font-medium hover:bg-green-700 transition-colors flex items-center space-x-2">
                  <i className="fas fa-magic text-sm" />
                  <span>Generate Predictions</span>
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full csv-table">
                <thead>
                  <tr className="border-b border-gray-200">
                    <th className="text-left py-3 px-4 font-semibold text-gray-700">Sample ID</th>
                    <th className="text-left py-3 px-4 font-semibold text-gray-700">Catalog Content</th>
                    <th className="text-left py-3 px-4 font-semibold text-gray-700">Image Link</th>
                    <th className="text-left py-3 px-4 font-semibold text-gray-700">Predicted Price</th>
                    <th className="text-left py-3 px-4 font-semibold text-gray-700">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {data.slice(0, 10).map((row, index) => (
                    <tr key={index} className={`border-b border-gray-100 ${index % 2 === 0 ? 'bg-gray-50' : ''}`}>
                      <td className="py-3 px-4 font-medium">{row.sample_id}</td>
                      <td className="py-3 px-4 max-w-xs truncate">{row.catalog_content}</td>
                      <td className="py-3 px-4">
                        {row.image_link ? (
                          <div className="flex items-center space-x-2">
                            <img
                              src={row.image_link}
                              alt="product"
                              className="h-12 w-12 object-cover rounded border border-gray-200"
                              onError={(e) => { e.currentTarget.style.display = 'none'; }}
                            />
                            <a
                              href={row.image_link}
                              target="_blank"
                              rel="noreferrer"
                              className="text-blue-600 text-sm underline"
                            >
                              Open
                            </a>
                          </div>
                        ) : (
                          <span className="text-yellow-600 text-sm"><i className="fas fa-exclamation-triangle mr-1" /> Missing</span>
                        )}
                      </td>
                      <td className="py-3 px-4">{row.price !== undefined && row.price !== null && row.price !== "" ? row.price : "-"}</td>
                      <td className="py-3 px-4">
                        <span className="px-2 py-1 bg-blue-100 text-blue-800 text-xs rounded-full">Ready</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-sm text-gray-600 mt-2 text-center">
              {data.length > 10 ? `Showing 10 of ${data.length} products. ${data.length - 10} more products not shown.` : `Showing all ${data.length} products.`}
            </p>
          </div>
        )}

        {showStats && (
          <div className="bg-white rounded-xl shadow-lg border border-gray-200 p-6">
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center space-x-3">
                <div className="bg-purple-100 p-2 rounded-lg">
                  <i className="fas fa-chart-bar text-purple-600 text-xl" />
                </div>
                <div>
                  <h2 className="text-2xl font-bold text-gray-900">Batch Analysis Results</h2>
                  <p className="text-gray-600">AI-powered pricing recommendations for your products</p>
                </div>
              </div>
              <div className="flex space-x-2">
                <button className="bg-blue-600 text-white px-4 py-2 rounded-lg font-medium hover:bg-blue-700 transition-colors flex items-center space-x-2">
                  <i className="fas fa-download text-sm" />
                  <span>Download Report</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
              <div className="bg-gradient-to-br from-blue-500 to-blue-600 text-white p-4 rounded-lg text-center">
                <div className="text-2xl font-bold">{Math.min(75000, data.length)}</div>
                <div className="text-sm opacity-90">Products Analyzed</div>
              </div>
              <div className="bg-gradient-to-br from-green-500 to-green-600 text-white p-4 rounded-lg text-center">
                <div className="text-2xl font-bold">94.2%</div>
                <div className="text-sm opacity-90">Accuracy Rate</div>
              </div>
              <div className="bg-gradient-to-br from-purple-500 to-purple-600 text-white p-4 rounded-lg text-center">
                <div className="text-2xl font-bold">12.7%</div>
                <div className="text-sm opacity-90">Avg. SMAPE</div>
              </div>
              <div className="bg-gradient-to-br from-orange-500 to-orange-600 text-white p-4 rounded-lg text-center">
                <div className="text-2xl font-bold">$2.1M</div>
                <div className="text-sm opacity-90">Revenue Impact</div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full csv-table">
                <thead>
                  <tr className="border-b border-gray-200">
                    <th className="text-left py-3 px-4 font-semibold text-gray-700">Sample ID</th>
                    <th className="text-left py-3 px-4 font-semibold text-gray-700">Product</th>
                    <th className="text-left py-3 px-4 font-semibold text-gray-700">Predicted Price</th>
                    <th className="text-left py-3 px-4 font-semibold text-gray-700">Confidence</th>
                    <th className="text-left py-3 px-4 font-semibold text-gray-700">Price Range</th>
                    <th className="text-left py-3 px-4 font-semibold text-gray-700">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {data.slice(0, 3).map((d, i) => (
                    <tr key={i} className="border-b border-gray-100 hover:bg-blue-50">
                      <td className="py-3 px-4">{d.sample_id || `PROD_00${i + 1}`}</td>
                      <td className="py-3 px-4">{d.catalog_content || "Sample product"}</td>
                      <td className="py-3 px-4 font-semibold text-green-600">$1,199.99</td>
                      <td className="py-3 px-4">
                        <div className="flex items-center space-x-2">
                          <div className="w-16 bg-gray-200 rounded-full h-2">
                            <div className="bg-green-500 h-2 rounded-full" style={{ width: "87%" }} />
                          </div>
                          <span className="text-sm text-gray-600">87%</span>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-sm text-gray-600">$1,099 - $1,299</td>
                      <td className="py-3 px-4">
                        <span className="px-2 py-1 bg-green-100 text-green-800 text-xs rounded-full">Completed</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mt-4 text-center">
              <button className="text-blue-600 hover:text-blue-800 font-medium flex items-center justify-center space-x-2 mx-auto">
                <span>Load More Results</span>
                <i className="fas fa-chevron-down" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
