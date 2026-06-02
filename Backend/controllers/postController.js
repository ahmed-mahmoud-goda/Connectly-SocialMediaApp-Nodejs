const customError = require("../utils/customError.js");
const asyncErrorHandler = require("../utils/asyncErrorHandler.js");
const sharp = require("sharp");
const { uploadToCloudinary, cloudinary } = require("../utils/cloudinary.js");
const Post = require("../models/postModel.js");
const User = require("../models/userModel.js");
const Comment = require("../models/commentModel.js");

const createPost = asyncErrorHandler(async (req,res,next)=>{
    const {caption} = req.body;
    const image = req.file;
    const userId = req.user.id;

    if(!image){
        return next(new customError("Image is required",400))
    }
    const optimizedImage = await sharp(image.buffer).resize({
        width:800,
        height:800,
        fit:"inside",
    }).toFormat("jpeg",{quality:80}).toBuffer();

    const fileUri = `data:image/jpeg;base64,${optimizedImage.toString("base64")}`

    let cloudResponse;
    try{
        cloudResponse = await uploadToCloudinary(fileUri);
    }
    catch(error){
        return next(new customError("Image upload failed. Please try again.", 500));
    }
    let post = await Post.create({
        caption,
        image:{
            url:cloudResponse.secure_url,
            publicId: cloudResponse.public_id
        },
        user:userId
    });

    await User.findByIdAndUpdate(userId, { $push: { posts: post._id } });
    
    post = await post.populate({
        path:"user",
        select: "username email bio profilePicture"
    });

    return res.status(201).json({
        status: "success",
        message:"Post created successfully",
        data:{
            post
        }
    })
})

const getAllPosts = asyncErrorHandler(async (req,res,next)=>{
    const posts = await Post.find().populate({
        path:"user",
        select:"username profilePicture bio",
    }).populate({
        path:"comments",
        select:"text user",
        populate:{
            path:"user",
            select: "username profilePicture",
        }
    }).sort({createdAt:-1});
    
    return res.status(200).json({
        status:"success",
        results: posts.length,
        data:{
            posts,
        }
    })
})

const getUserPosts = asyncErrorHandler(async (req,res,next)=>{
    const userId = req.params.id;

    const posts = await Post.find({user:userId}).populate({
        path:"comments",
        select:"text user",
        populate:{
            path:"user",
            select:"username profilePicture",
        },
    }).sort({createdAt:-1});

    return res.status(200).json({
        status:"success",
        results:posts.length,
        data:{
            posts
        }
    })
})

const toggleSavePost = asyncErrorHandler(async (req,res,next)=>{
    const userId = req.user._id;
    const postId = req.params.id;

    const user = await User.findById(userId);

    if(!user){
        return next(new customError("User not found",404));
    }
    const isPostSaved = user.savedPosts.includes(postId);
    if(isPostSaved){
        await User.findByIdAndUpdate(userId, { $pull: { savedPosts: postId } });
    }
    else{
        await User.findByIdAndUpdate(userId, { $addToSet: { savedPosts: postId } });
    }
    return res.status(200).json({
        status: "success",
        message: isPostSaved ? "Post removed from saved posts" : "Post added to saved posts",
    });
})

const deletePost = asyncErrorHandler(async (req,res,next)=>{
    const {id} = req.params;
    const userId = req.user.id;

    const post = await Post.findById(id).populate("user");
    if(!post){
        return next(new customError("Post not found",404));
    }

    if(post.user._id.toString() !== userId){
        return next(new customError("You are not authorized to delete this post",403));
    }

    await User.updateOne({_id:userId},{$pull:{posts:id}});
    await User.updateMany({savedPosts:id},{$pull:{savedPosts:id}});
    await Comment.deleteMany({post:id});

    if(post.image.publicId){
        await cloudinary.uploader.destroy(post.image.publicId);
    }

    await Post.findByIdAndDelete(id);
    res.status(200).json({
        status:"success",
        message:"Post deleted successfully"
    })
})

const toggleLikePost = asyncErrorHandler(async (req,res,next)=>{
    const {id} = req.params;
    const userId = req.user.id;

    const post = await Post.findById(id);
    if(!post){
        return next(new customError("Post not found",404));
    }

    const isLiked = post.likes.includes(userId);

    if(isLiked){
        await Post.findByIdAndUpdate(id,{$pull:{likes:userId}},{new:true});
        return res.status(200).json({
            status:"success",
            message:"Post disliked successfully"
        })
    }
    else{
        await Post.findByIdAndUpdate(id,{$addToSet:{likes:userId}},{new:true});
        return res.status(200).json({
            status:"success",
            message:"Post liked successfully"
        })
    }
})

const addComment = asyncErrorHandler(async (req,res,next)=>{
    const {id} = req.params;
    const userId = req.user._id;

    const {text} = req.body;

    const post = await Post.findById(id);
    if(!post){
        return next(new customError("Post not found",404));
    }

    const comment = await Comment.create({
        text,
        user:userId,
        post:id,
    });

    post.comments.push(comment);
    await post.save({validateBeforeSave:false});

    await comment.populate({
        path:"user",
        select:"username profilePicture bio",
    })

    res.status(200).json({
        status:"success",
        message:"Comment added successfully",
        data:{
            comment
        }
    })
})

module.exports = {createPost, getAllPosts, getUserPosts, toggleSavePost, deletePost, toggleLikePost, addComment}