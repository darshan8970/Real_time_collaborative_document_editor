const mongoose = require('mongoose');

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    password: {
      type: String,
      required: true,
    },
    avatarColor: {
      type: String,
      default: function () {
        const colors = [
          '#F87171', '#FBBF24', '#34D399', '#60A5FA', 
          '#A78BFA', '#F472B6', '#38BDF8', '#4ADE80'
        ];
        return colors[Math.floor(Math.random() * colors.length)];
      },
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('User', userSchema);
