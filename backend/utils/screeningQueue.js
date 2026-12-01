const fs = require("fs");
const path = require("path");
const axios = require("axios");
const Submission = require("../models/Submission");
const Track = require("../models/Track");
const { extractText } = require("./textExtractor");
const aiService = require("./aiService");

class ScreeningQueue {
  constructor() {
    this.isProcessing = false;
  }

  /**
   * Adds a submission to the queue and triggers processing.
   * @param {String} submissionId - ID of submission to screen
   */
  async enqueue(submissionId) {
    console.log(`[Screening Queue] Enqueuing submission ${submissionId}`);
    try {
      await Submission.findByIdAndUpdate(submissionId, {
        status: "screening_pending",
        shortlistStatus: "pending",
      });
      this.processNext();
    } catch (err) {
      console.error(`[Screening Queue] Error enqueuing submission:`, err);
    }
  }

  async processNext() {
    if (this.isProcessing) return;
    
    this.isProcessing = true;
    let submission = null;

    try {
      // Atomically claim the oldest pending submission to prevent race conditions
      submission = await Submission.findOneAndUpdate(
        { status: "screening_pending" },
        { status: "screening" },
        { sort: { createdAt: 1 }, new: true }
      );

      if (!submission) {
        this.isProcessing = false;
        return; // Queue is fully processed
      }

      console.log(`[Screening Queue] Starting screening for submission: ${submission._id} (${submission.projectTitle})`);

      // Read file buffer from Cloudinary URL or local file path
      const fileUrl = submission.fileUrl;
      let fileBuffer;

      if (fileUrl.startsWith("http://") || fileUrl.startsWith("https://")) {
        console.log(`[Screening Queue] Downloading remote deliverable from: ${fileUrl}`);
        const response = await axios.get(fileUrl, { responseType: "arraybuffer" });
        fileBuffer = Buffer.from(response.data);
      } else {
        const relativePath = fileUrl.startsWith("/") ? fileUrl.substring(1) : fileUrl;
        const fullPath = path.join(__dirname, "..", relativePath);
        if (!fs.existsSync(fullPath)) {
          throw new Error(`Submission deliverable file not found on local disk: ${fullPath}`);
        }
        fileBuffer = await fs.promises.readFile(fullPath);
      }
      
      // Step 1: Extract text
      console.log(`[Screening Queue] Extracting text from: ${submission.fileName}`);
      const text = await extractText(fileBuffer, submission.fileName);
      submission.extractedText = text;

      // Fetch track details if any
      let trackName = "General";
      if (submission.track) {
        const track = await Track.findById(submission.track);
        if (track) {
          trackName = track.name;
        }
      }

      // Step 2: Call OpenRouter AI service
      console.log(`[Screening Queue] Calling OpenRouter for evaluation...`);
      const evaluation = await aiService.evaluateSubmission(submission, trackName);

      // Step 3: Save analysis results
      submission.aiScore = evaluation.score;
      submission.aiFeedback = evaluation.feedback;
      submission.aiDomains = evaluation.domains;
      submission.aiAnalysis = evaluation.aiAnalysis;
      submission.aiProcessedAt = new Date();
      
      // Step 4: Update status to "screened" without leaving stale shortlist eligibility
      submission.status = "screened";
      if (submission.shortlistStatus === "shortlisted") {
        submission.shortlistStatus = "pending";
      }
      await submission.save();

      console.log(`[Screening Queue] Successfully screened submission: ${submission.projectTitle} (Score: ${submission.aiScore})`);
    } catch (err) {
      console.error(`[Screening Queue] Failed to screen submission:`, err);
      if (submission) {
        try {
          // Fallback to submitted state with error feedback
          await Submission.findByIdAndUpdate(submission._id, {
            status: "submitted",
            aiFeedback: `AI Screening Failed: ${err.message}`
          });
        } catch (saveErr) {
          console.error(`[Screening Queue] Error recovering failed submission state:`, saveErr);
        }
      }
    } finally {
      this.isProcessing = false;
      // Yield execution then pull the next item in line
      setImmediate(() => this.processNext());
    }
  }
}

const queueInstance = new ScreeningQueue();

// Self-bootstrapping: Auto-resume any stuck/pending jobs 5 seconds after server starts (disabled in test runs)
if (process.env.NODE_ENV !== "test") {
  const bootTimer = setTimeout(() => {
    console.log("[Screening Queue] Starting persistent queue scanner...");
    queueInstance.processNext();
  }, 5000);
  if (typeof bootTimer.unref === "function") {
    bootTimer.unref();
  }
}

module.exports = queueInstance;
