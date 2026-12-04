import express from "express"

const app = express();
const PORT = 4000;

app.get("/", (req,res) => {
    res.send("Welcome to SeatSure!");
});

app.get("/health" , (req,res) => {
    res.json({status : "ok"});
});

app.listen(PORT, () =>{
    console.log(`Server is running on http://localhost;${PORT}`);
});

