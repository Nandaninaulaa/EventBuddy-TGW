const multer = require("multer");
const { AppError } = require("../utils/errorHandler");

// Use memory storage so we can inspect the buffer before writing to disk
const storage = multer.memoryStorage();

// Multer instance with size limit
const upload = multer({
  storage,
  limits: {
    fileSize: 10 * 1024 * 1024, // 10 MB hard limit
  },
  fileFilter: (req, file, cb) => {
    // Quick MIME type check (first line of defence)
    const allowedMimes = [
      "application/pdf",
      "application/vnd.openxmlformats-officedocument.presentationml.presentation", // .pptx
    ];

    if (!allowedMimes.includes(file.mimetype)) {
      return cb(
        new AppError(
          "Only PDF and PPTX files are allowed for submission.",
          400
        ),
        false
      );
    }
    cb(null, true);
  },
});

// Banner upload — accepts common image formats, 5 MB limit
const bannerUpload = multer({
  storage,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5 MB
  },
  fileFilter: (req, file, cb) => {
    const allowedMimes = ["image/jpeg", "image/png", "image/webp", "image/gif"];
    if (!allowedMimes.includes(file.mimetype)) {
      return cb(
        new AppError("Only JPEG, PNG, WebP, and GIF images are allowed for banners.", 400),
        false
      );
    }
    cb(null, true);
  },
});

/**
 * Magic-byte validation middleware.
 * Inspects the first 4 bytes of the uploaded file buffer to verify
 * the actual file format matches the declared extension.
 *
 * PDF  magic bytes: 25 50 44 46  (%PDF)
 * PPTX magic bytes: 50 4B 03 04  (PK zip signature for Office Open XML)
 */
const validateFileContent = (req, res, next) => {
  if (!req.file) {
    return next(new AppError("No file was uploaded.", 400));
  }

  const buffer = req.file.buffer;
  if (!buffer || buffer.length < 4) {
    return next(new AppError("Uploaded file is empty or too small to validate.", 400));
  }

  // Read the first 4 bytes as uppercase hex
  const hexSignature = buffer.slice(0, 4).toString("hex").toUpperCase();
  const ext = req.file.originalname.split(".").pop().toLowerCase();

  const MAGIC = {
    pdf: "25504446",   // %PDF
    pptx: "504B0304",  // PK\x03\x04 (ZIP/OOXML container)
  };

  let isValid = false;

  if (ext === "pdf" && hexSignature === MAGIC.pdf) {
    isValid = true;
  } else if (ext === "pptx" && hexSignature === MAGIC.pptx) {
    isValid = true;
  }

  if (!isValid) {
    return next(
      new AppError(
        `File content does not match its .${ext} extension. Upload a genuine PDF or PPTX file.`,
        400
      )
    );
  }

  next();
};

/**
 * Image content validation middleware.
 * Verifies magic bytes for JPEG, PNG, GIF, and WebP files.
 */
const validateImageContent = (req, res, next) => {
  if (!req.file) {
    return next(new AppError("No image file was uploaded.", 400));
  }

  const buffer = req.file.buffer;
  if (!buffer || buffer.length < 12) {
    return next(new AppError("Uploaded image file is empty or corrupted.", 400));
  }

  const ext = (req.file.originalname || "").split(".").pop().toLowerCase();
  const hex4 = buffer.slice(0, 4).toString("hex").toUpperCase();
  const hex3 = buffer.slice(0, 3).toString("hex").toUpperCase();

  let isValid = false;

  // JPEG: FF D8 FF
  if (["jpg", "jpeg"].includes(ext) && hex3 === "FFD8FF") {
    isValid = true;
  }
  // PNG: 89 50 4E 47
  else if (ext === "png" && hex4 === "89504E47") {
    isValid = true;
  }
  // GIF: 47 49 46 38 (GIF8)
  else if (ext === "gif" && hex4 === "47494638") {
    isValid = true;
  }
  // WebP: RIFF (52 49 46 46) ... WEBP (57 45 42 50 at offset 8)
  else if (ext === "webp" && hex4 === "52494646") {
    const webpTag = buffer.slice(8, 12).toString("ascii");
    if (webpTag === "WEBP") {
      isValid = true;
    }
  }

  if (!isValid) {
    return next(
      new AppError(
        `File content does not match image format (.${ext}). Upload a genuine JPEG, PNG, GIF, or WebP image.`,
        400
      )
    );
  }

  next();
};

module.exports = {
  upload,
  bannerUpload,
  validateFileContent,
  validateImageContent,
};
