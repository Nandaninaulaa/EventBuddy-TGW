const fs = require("fs");
const path = require("path");

// Lazy load parsers to avoid startup crashes if they are still installing
let pdfParse = null;
let officeParser = null;

try {
  pdfParse = require("pdf-parse");
} catch (e) {}

try {
  officeParser = require("officeparser");
} catch (e) {}

/**
 * Extracts raw text from an uploaded file buffer.
 * Supports PDF and PPTX formats.
 * @param {Buffer} buffer - File buffer
 * @param {String} originalName - Original filename with extension
 * @returns {Promise<String>} Extracted text content
 */
async function extractText(buffer, originalName) {
  const ext = path.extname(originalName).toLowerCase();
  
  if (ext === ".pdf") {
    if (!pdfParse) {
      pdfParse = require("pdf-parse");
    }
    try {
      const data = await pdfParse(buffer);
      return data.text || "";
    } catch (err) {
      console.error("Error parsing PDF text contents:", err);
      return `[PDF Text Extraction Failed: ${err.message}]`;
    }
  } 
  
  if (ext === ".pptx") {
    if (!officeParser) {
      officeParser = require("officeparser");
    }
    // Create temp directory in backend/temp if it doesn't exist
    const tempDir = path.join(__dirname, "..", "temp");
    if (!fs.existsSync(tempDir)) {
      fs.mkdirSync(tempDir, { recursive: true });
    }

    const tempFilePath = path.join(tempDir, `temp-${Date.now()}-${Math.round(Math.random() * 1e9)}.pptx`);
    
    try {
      // Write buffer to temporary file
      await fs.promises.writeFile(tempFilePath, buffer);
      
      // Parse file contents
      const text = await officeParser.parseOffice(tempFilePath);
      
      // Cleanup file
      await fs.promises.unlink(tempFilePath);
      return text || "";
    } catch (err) {
      console.error("Error parsing PPTX text contents:", err);
      // Clean up file if it exists
      if (fs.existsSync(tempFilePath)) {
        try {
          await fs.promises.unlink(tempFilePath);
        } catch (unlinkErr) {}
      }
      return `[PPTX Text Extraction Failed: ${err.message}]`;
    }
  }

  return `[Unsupported file format for text extraction: ${ext}]`;
}

module.exports = {
  extractText
};
