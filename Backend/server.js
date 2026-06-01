const dotenv = require('dotenv');
dotenv.config();
const app = require('./app.js');
const mongoose = require("mongoose");

process.on('uncaughtException', (err) => {
    console.log(err.name, err.message);
    console.log("Uncaught Exception occured, Shutting down...");
    process.exit(1);
})

mongoose.connect(process.env.DB)
        .then(()=>{
            console.log("DB works successfully");
        })
        .catch((err)=>{
            console.log(err);
        })

const port = process.env.PORT || 8000;


const server = app.listen(port,()=>{
    console.log("Server is running");
});


process.on('unhandledRejection', (err) => {
    console.log(err.name, err.message);
    console.log("Unhandled Rejection occured, Shutting down...");
    server.close(() => {
        process.exit(1);
    })
});