const express = require('express');
const morgan = require('morgan');
const helmet = require('helmet');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const sanitize = require('mongo-sanitize');
const path = require('path');
const customError = require('./utils/customError.js');
const globalErrorHandler = require('./controllers/errorController.js')
const authRouter = require("./routes/authRoutes.js");
const userRouter = require("./routes/userRoutes.js");
const postRouter = require("./routes/postRoutes.js");

const app = express();

app.use('/', express.static("uploads"));
app.use(cookieParser());
app.use(helmet());
app.use(cors({
    origin: ["https://localhost:3000"],
    credentials: true
}));
app.use(express.static(path.join(__dirname,"public")));
if(process.env.Node_ENV ==='development'){
    app.use(morgan("dev"));
}
app.use(express.json({limit: "10kb"}));
app.use((req, res, next) => {
    req.body = sanitize(req.body);
    next();
});
app.use(globalErrorHandler);


app.use("/api/v1/auth",authRouter);
app.use("/api/v1/users",userRouter);
app.use("/api/v1/posts",postRouter);

app.use((req,res,next)=>{
    const err = new CustomError(`URL: ${req.originalUrl} is not found`,404);
    next(err);
})

module.exports = app;