import mongoose,{Schema} from 'mongoose';
const userSchema=new Schema({_id:{type:String},name:{type:String,trim:true},email:{type:String,lowercase:true,index:true},image:String,role:{type:String,enum:['customer','manager','admin'],default:'customer'},phone:String,isActive:{type:Boolean,default:true},business:{name:String,description:String,address:String,phone:String,image:String}},{timestamps:true,strict:false});
export const User=mongoose.models.User||mongoose.model('User',userSchema,'user');
