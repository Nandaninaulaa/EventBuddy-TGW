process.env.NODE_ENV = "test";

const {
  test,
  describe,
  before,
  after,
  beforeEach,
  afterEach,
} = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const express = require("express");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");

const User = require("../models/User");
const Form = require("../models/Form");
const FormResponse = require("../models/FormResponse");
const Event = require("../models/Event");

const emailService = require("../utils/emailService");
const openRouterClient = require("../utils/openRouterClient");
const formsRouter = require("../routes/forms");
const { errorHandler } = require("../utils/errorHandler");
  });
});
