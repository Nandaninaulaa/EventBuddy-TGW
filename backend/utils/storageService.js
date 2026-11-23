const cloudinary = require("cloudinary").v2;

// Configure Cloudinary credentials from environment variables
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET
});

/**
 * Abstract storage interface.
 * Swap implementations (Local → Cloudinary) without changing route code.
 */
class StorageInterface {
  async upload(file, subfolder) {
    throw new Error("Method 'upload()' must be implemented.");
  }
  async delete(fileUrl) {
    throw new Error("Method 'delete()' must be implemented.");
  }
}

class CloudinaryStorageService extends StorageInterface {
  /**
   * Uploads a multer buffer file to Cloudinary.
   * @param {Object} file - Multer file object containing buffer
   * @param {String} subfolder - Directory/folder structure path on Cloudinary
   * @returns {String} Secure URL of the uploaded asset
   */
  async upload(file, subfolder = "eventbuddy") {
    if (!file || !file.buffer) {
      throw new Error("No file buffer provided for upload.");
    }

    return new Promise((resolve, reject) => {
      const uploadStream = cloudinary.uploader.upload_stream(
        {
          folder: subfolder,
          resource_type: "auto"
        },
        (error, result) => {
          if (error) {
            console.error("Cloudinary upload error:", error);
            return reject(error);
          }
          resolve(result.secure_url);
        }
      );
      uploadStream.end(file.buffer);
    });
  }

  /**
   * Deletes an uploaded asset from Cloudinary using its secure URL.
   * @param {String} fileUrl - Full secure URL of the asset
   * @returns {Boolean} Success indicator of the deletion request
   */
  async delete(fileUrl) {
    if (!fileUrl) return false;

    try {
      // Extract public_id from secure URL
      // Pattern: https://res.cloudinary.com/<cloud>/image/upload/v<version>/<folder>/<filename>.<ext>
      const parts = fileUrl.split("/");
      const uploadIndex = parts.indexOf("upload");
      if (uploadIndex === -1) {
        return false;
      }

      // Everything after "upload/vXXXXXXXX/"
      const publicIdWithExt = parts.slice(uploadIndex + 2).join("/");
      const lastDotIndex = publicIdWithExt.lastIndexOf(".");
      const publicId = lastDotIndex !== -1 
        ? publicIdWithExt.substring(0, lastDotIndex) 
        : publicIdWithExt;

      const result = await cloudinary.uploader.destroy(publicId);
      return result.result === "ok";
    } catch (err) {
      console.error("Cloudinary asset deletion failed:", err);
      return false;
    }
  }
}

// Export singleton instance
module.exports = new CloudinaryStorageService();
