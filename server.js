import express from "express";
import mongoose from "mongoose";
import dotenv from "dotenv";
import { v2 as cloudinary } from "cloudinary";
import cors from "cors";
import multer from "multer";
import fs from "fs";

dotenv.config();
const app = express();
app.use(cors());
app.use(express.json());

// MongoDB Connection
mongoose.connect(process.env.MONGO_URI, {
    useNewUrlParser: true,
    useUnifiedTopology: true
})
.then(() => console.log("MongoDB connected"))
.catch(err => console.error(err));

// Cloudinary Config
cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET
});

// Mongoose Schema
const imageSchema = new mongoose.Schema({
    title: String,
    url: String,
    publicId: String,
    tags: [String],
    uploadedAt: { type: Date, default: Date.now }
});
const Image = mongoose.model("Image", imageSchema);

// Multer setup for file upload
const upload = multer({ dest: "uploads/" });

// === Routes ===

// Upload image
app.post("/api/images", upload.single("image"), async (req, res) => {
    try {
        const { title, tags } = req.body;
        const filePath = req.file.path;

        const result = await cloudinary.uploader.upload(filePath, { folder: "demo" });

        fs.unlinkSync(filePath);

        const newImage = new Image({
            title,
            url: result.secure_url,
            publicId: result.public_id,
            tags: tags.split(",").map(tag => tag.trim())
        });

        await newImage.save();
        res.json(newImage);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Upload failed" });
    }
});

// Get all images
app.get("/api/images", async (req, res) => {
    try {
        const images = await Image.find().sort({ uploadedAt: -1 });
        res.json(images);
    } catch (err) {
        res.status(500).json({ error: "Server error" });
    }
});

// Update (Edit) image
app.put("/api/images/:id", async (req, res) => {
    try {
        const { title, tags } = req.body;

        const image = await Image.findById(req.params.id);
        if (!image) return res.status(404).json({ error: "Image not found" });

        if (title) image.title = title;
        if (tags) image.tags = Array.isArray(tags) ? tags : tags.split(",").map(tag => tag.trim());

        await image.save();

        res.json({ message: "Image updated successfully", image });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Update failed" });
    }
});

// Delete single image
app.delete("/api/images/:id", async (req, res) => {
    try {
        const image = await Image.findById(req.params.id);
        if (!image) return res.status(404).json({ error: "Image not found" });

        await cloudinary.uploader.destroy(image.publicId);
        await Image.findByIdAndDelete(req.params.id);

        res.json({ message: "Image deleted successfully" });
    } catch (err) {
        res.status(500).json({ error: "Delete failed" });
    }
});

// Bulk delete
app.delete("/api/images", async (req, res) => {
    try {
        const { ids } = req.body;
        if (!ids || !Array.isArray(ids) || ids.length === 0) {
            return res.status(400).json({ error: "No image IDs provided" });
        }

        const images = await Image.find({ _id: { $in: ids } });
        for (const img of images) {
            await cloudinary.uploader.destroy(img.publicId);
        }
        await Image.deleteMany({ _id: { $in: ids } });

        res.json({ message: `${images.length} images deleted successfully` });
    } catch (err) {
        res.status(500).json({ error: "Bulk delete failed" });
    }
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
