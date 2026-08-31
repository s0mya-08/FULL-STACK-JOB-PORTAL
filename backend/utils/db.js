import mongoose from "mongoose";

const localUri = 'mongodb://127.0.0.1:27017/jobportal';
const atlasUri = process.env.MONGO_ATLAS_URI;

const connectDB = async () => {
    const tryConnect = async (uri, label) => {
        try {
            await mongoose.connect(uri);
            console.log(`MongoDB connected successfully (${label})`);
            return true;
        } catch (error) {
            console.warn(`MongoDB connection error (${label}):`, error.message || error);
            return false;
        }
    };

    if (process.env.MONGO_URI) {
        if (await tryConnect(process.env.MONGO_URI, 'MONGO_URI')) {
            return;
        }
        if (atlasUri && atlasUri !== process.env.MONGO_URI) {
            if (await tryConnect(atlasUri, 'MONGO_ATLAS_URI fallback')) {
                return;
            }
        }
        if (process.env.MONGO_URI === localUri && atlasUri) {
            if (await tryConnect(atlasUri, 'MONGO_ATLAS_URI second fallback')) {
                return;
            }
        }
    } else {
        if (await tryConnect(localUri, 'local')) {
            return;
        }
        if (atlasUri) {
            if (await tryConnect(atlasUri, 'MONGO_ATLAS_URI fallback')) {
                return;
            }
        }
    }

    throw new Error('Unable to connect to MongoDB using configured URIs. Please verify your MONGO_URI or MONGO_ATLAS_URI settings.');
};

export default connectDB;