const { test, describe } = require("node:test");
const assert = require("node:assert");
const { validateFileContent, validateImageContent } = require("../middlewares/fileUpload");

describe("File Upload Security & Magic-Byte Validation Tests", () => {
  test("validateFileContent accepts valid PDF file buffer", (t, done) => {
    const pdfHeader = Buffer.from([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37]); // %PDF-1.7
    const req = {
      file: {
        originalname: "project_proposal.pdf",
        mimetype: "application/pdf",
        buffer: pdfHeader,
      },
    };
    const res = {};

    validateFileContent(req, res, (err) => {
      assert.strictEqual(err, undefined);
      done();
    });
  });

  test("validateFileContent accepts valid PPTX file buffer (ZIP container signature)", (t, done) => {
    const pptxHeader = Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00, 0x06, 0x00]); // PK\x03\x04
    const req = {
      file: {
        originalname: "presentation.pptx",
        mimetype: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        buffer: pptxHeader,
      },
    };
    const res = {};

    validateFileContent(req, res, (err) => {
      assert.strictEqual(err, undefined);
      done();
    });
  });

  test("validateFileContent rejects spoofed file with fake .pdf extension", (t, done) => {
    // An executable / script disguised as PDF
    const fakePdfBuffer = Buffer.from([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00, 0x00, 0x00]); // MZ executable signature
    const req = {
      file: {
        originalname: "malicious.pdf",
        mimetype: "application/pdf",
        buffer: fakePdfBuffer,
      },
    };
    const res = {};

    validateFileContent(req, res, (err) => {
      assert.ok(err);
      assert.strictEqual(err.statusCode, 400);
      assert.match(err.message, /does not match its \.pdf extension/i);
      done();
    });
  });

  test("validateFileContent rejects missing or empty file", (t, done) => {
    const req = { file: null };
    const res = {};

    validateFileContent(req, res, (err) => {
      assert.ok(err);
      assert.strictEqual(err.statusCode, 400);
      assert.match(err.message, /no file was uploaded/i);
      done();
    });
  });

  test("validateImageContent accepts genuine JPEG file buffer", (t, done) => {
    const jpegBuffer = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]);
    const req = {
      file: {
        originalname: "banner.jpg",
        mimetype: "image/jpeg",
        buffer: jpegBuffer,
      },
    };
    const res = {};

    validateImageContent(req, res, (err) => {
      assert.strictEqual(err, undefined);
      done();
    });
  });

  test("validateImageContent accepts genuine PNG file buffer", (t, done) => {
    const pngBuffer = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
    const req = {
      file: {
        originalname: "banner.png",
        mimetype: "image/png",
        buffer: pngBuffer,
      },
    };
    const res = {};

    validateImageContent(req, res, (err) => {
      assert.strictEqual(err, undefined);
      done();
    });
  });

  test("validateImageContent accepts genuine GIF file buffer", (t, done) => {
    const gifBuffer = Buffer.from([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0x20, 0x00, 0x20, 0x00, 0x80, 0x00]); // GIF89a
    const req = {
      file: {
        originalname: "animation.gif",
        mimetype: "image/gif",
        buffer: gifBuffer,
      },
    };
    const res = {};

    validateImageContent(req, res, (err) => {
      assert.strictEqual(err, undefined);
      done();
    });
  });

  test("validateImageContent accepts genuine WebP file buffer", (t, done) => {
    // RIFF (offset 0) + size (offset 4) + WEBP (offset 8)
    const webpBuffer = Buffer.concat([
      Buffer.from([0x52, 0x49, 0x46, 0x46]), // RIFF
      Buffer.from([0x24, 0x00, 0x00, 0x00]), // chunk size
      Buffer.from("WEBP", "ascii"),          // WEBP
    ]);
    const req = {
      file: {
        originalname: "hero.webp",
        mimetype: "image/webp",
        buffer: webpBuffer,
      },
    };
    const res = {};

    validateImageContent(req, res, (err) => {
      assert.strictEqual(err, undefined);
      done();
    });
  });

  test("validateImageContent rejects script disguised as an image", (t, done) => {
    const maliciousScriptBuffer = Buffer.from("<?php echo 'malicious code'; ?> // padding to reach 12 bytes");
    const req = {
      file: {
        originalname: "exploit.png",
        mimetype: "image/png",
        buffer: maliciousScriptBuffer,
      },
    };
    const res = {};

    validateImageContent(req, res, (err) => {
      assert.ok(err);
      assert.strictEqual(err.statusCode, 400);
      assert.match(err.message, /does not match image format/i);
      done();
    });
  });
});
