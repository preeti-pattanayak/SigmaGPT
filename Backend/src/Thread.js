import mongoose from 'mongoose';

const message = new mongoose.Schema(
  { role: { type: String, enum: ['user', 'assistant'], required: true }, content: { type: String, required: true }, image: String },
  { timestamps: true }
);

export default mongoose.model('Thread', new mongoose.Schema(
  { title: String, messages: [message] },
  { timestamps: true }
));
