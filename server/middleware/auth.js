import jwt from "jsonwebtoken";

//Guard 1: Is the user logged in ?
export function requireAuth(req,res,next){
    const authHeader = req.headers.authorization;

    if(!authHeader || !authHeader.startsWith("Bearer ")){
        return res.status(401).json({error:"Please log in first"});
    }

    const token = authHeader.split(" ")[1];

    try{
        const payload = jwt.verify(token, process.env.JWT_SECRET);
        req.user = payload;
        next();
    }catch(err){
        return res.status(401).json({error:"Your session is invalid or had expired. Please log in again"});
    }
}

//Guard 2: is the user an admin? (always use after requireAuth)
export function requireAdmin(req,res,next){
    if(req.user.role!="admin"){
        return res.status(403).json({error: "Only admins can do this"});
    }
    next();
}