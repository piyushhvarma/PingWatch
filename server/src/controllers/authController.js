const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const AppError = require('../utils/AppError');

const signToken = (user) =>
  jwt.sign({ sub: user.id }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN || '7d' });

const register = async (req, res) => {
  const { name, email, password } = req.body;
  if (await User.exists({ email: email.toLowerCase() })) throw new AppError(409, 'Email is already registered');

  const user = await User.create({ name, email, passwordHash: await bcrypt.hash(password, 10) });
  res.status(201).json({ success: true, data: { token: signToken(user), user } });
};

const login = async (req, res) => {
  const { email, password } = req.body;
  const user = await User.findOne({ email: email.toLowerCase() });
  // Same message for unknown email and wrong password, so the API does not reveal which emails exist.
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    throw new AppError(401, 'Invalid email or password');
  }
  res.json({ success: true, data: { token: signToken(user), user } });
};

const me = async (req, res) => {
  const user = await User.findById(req.userId);
  if (!user) throw new AppError(401, 'User no longer exists');
  res.json({ success: true, data: { user } });
};

module.exports = { register, login, me };
