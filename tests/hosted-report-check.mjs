// Explicit acceptance run against the owner's hosted HyperGear project.
// Creates its own QA product/category, then archives both in finally.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {writeFile} from 'node:fs/promises';
import {io} from 'socket.io-client';
import {client} from './helpers.mjs';
if(process.env.HG_LIVE_TEST!=='1'||!process.env.HG_ADMIN_PASSWORD||!process.env.HG_CUSTOMER_EMAIL||!process.env.HG_CUSTOMER_PASSWORD)throw Error('Explicit HG_LIVE_TEST=1 and admin credentials are required.');
const origin=process.env.HG_ORIGIN??'https://hypergearstore-vn.onrender.com',base=origin+'/api';
const urls={auth:base+'/auth',catalog:base+'/catalog',order:base+'/orders',ai:base+'/ai'};
const admin=client(urls),shopper=client(urls),guest=client(urls),other=client(urls),rows=[];
let productId,categoryId,socket;
const record=(name,condition)=>{rows.push({id:'H'+String(rows.length+1).padStart(2,'0'),name,pass:!!condition});};
try{
 let r=await admin('auth','/login','POST',{email:process.env.HG_ADMIN_EMAIL??'admin@gmail.com',password:process.env.HG_ADMIN_PASSWORD});assert.equal(r.status,200);
 r=await shopper('auth','/login','POST',{email:process.env.HG_CUSTOMER_EMAIL,password:process.env.HG_CUSTOMER_PASSWORD});assert.equal(r.status,200);let user=r.data.user;
 record('Khách chưa đăng nhập không xem hồ sơ',(await guest('auth','/me')).status===401);
 record('Customer không truy cập danh sách khách hàng',(await shopper('auth','/admin/users')).status===403);
 record('Admin xem danh sách khách hàng',(await admin('auth','/admin/users')).status===200);
 record('Số lượng địa chỉ ban đầu hợp lệ',user.addresses.length===1);
 const address={recipient:'Khách kiểm thử',phone:'0901234567',street:'123 Nguyễn Hữu Thọ',ward:'Tân Hưng',province:'Hồ Chí Minh',isDefault:false};
 r=await shopper('auth','/addresses','POST',address);record('Thêm địa chỉ thứ hai',r.status===201);let second=r.data.user.addresses.at(-1)._id;
 r=await shopper('auth','/addresses','POST',address);record('Thêm địa chỉ thứ ba',r.status===201);let third=r.data.user.addresses.at(-1)._id;
 record('Từ chối địa chỉ thứ tư',(await shopper('auth','/addresses','POST',address)).status===400);
 r=await shopper('auth','/addresses/'+second,'PATCH',{...address,street:'124 Nguyễn Hữu Thọ',isDefault:true});record('Đổi địa chỉ mặc định duy nhất',r.status===200&&r.data.user.addresses.filter(a=>a.isDefault).length===1);
 r=await shopper('auth','/addresses/'+second,'DELETE');record('Xóa địa chỉ vẫn giữ một mặc định',r.status===200&&r.data.user.addresses.filter(a=>a.isDefault).length===1);await shopper('auth','/addresses/'+third,'DELETE');
 const stamp=randomUUID().slice(0,8);const category='QA report '+stamp;
 r=await admin('catalog','/admin/categories','POST',{name:category});assert.equal(r.status,201);categoryId=r.data._id;record('Admin tạo danh mục kiểm thử',true);
 const sample=(await guest('catalog','/products?limit=1')).data.items[0];const image=sample.image;
 const body={name:'QA report '+stamp,slug:'qa-report-'+stamp,brand:'HyperGear QA',category,shortDescription:'Sản phẩm tạm dùng để nghiệm thu tính năng trên hosting.',description:Array.from({length:5},(_,i)=>'Dòng mô tả kiểm thử số '+(i+1)),images:[image,image,image],variants:[{sku:'QA-'+stamp+'-A',name:'Phiên bản A',price:200000,costPrice:100000,stock:5,image},{sku:'QA-'+stamp+'-B',name:'Phiên bản B',price:250000,costPrice:120000,stock:6,image}],specs:{},active:true};
 r=await admin('catalog','/admin/products','POST',body);assert.equal(r.status,201);productId=r.data._id;record('Admin tạo sản phẩm với hai biến thể',true);
 r=await guest('catalog','/products/'+body.slug);record('Chi tiết có hai biến thể và không lộ giá vốn',r.status===200&&r.data.variants.length===2&&r.data.variants[0].costPrice===undefined);
 record('Tìm theo từ khóa',(await guest('catalog','/products?q='+encodeURIComponent(stamp))).data.items.some(p=>p.id===productId));
 record('Lọc danh mục',(await guest('catalog','/products?category='+encodeURIComponent(category))).data.total===1);
 record('Lọc hãng',(await guest('catalog','/products?brand='+encodeURIComponent(body.brand))).data.items.some(p=>p.id===productId));
 record('Khoảng giá sai bị từ chối',(await guest('catalog','/products?minPrice=500000&maxPrice=100000')).status===400);
 r=await guest('catalog','/products?limit=1&page=2');record('Phân trang catalog',r.status===200&&r.data.page===2&&r.data.items.length===1);
 for(const sort of ['name-asc','name-desc','price-asc','price-desc','newest'])record('Sắp xếp '+sort,(await guest('catalog','/products?sort='+sort)).status===200);
 r=await admin('catalog','/admin/products/'+productId,'PUT',{...body,name:body.name+' cập nhật'});record('Admin sửa sản phẩm',r.status===200&&r.data.name.endsWith('cập nhật'));
 record('Không ngừng danh mục đang có hàng',(await admin('catalog','/admin/categories/'+categoryId,'PATCH',{active:false})).status===409);
 socket=io(origin,{transports:['websocket'],timeout:15000,reconnection:false});await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('WebSocket connection timed out')),16000);socket.once('connect',()=>{clearTimeout(timer);resolve();});socket.once('connect_error',error=>{clearTimeout(timer);reject(error);});});
 const joined=await new Promise(resolve=>socket.emit('join-product',productId,resolve));record('WebSocket kết nối đúng phòng sản phẩm',joined?.joined===true);
 const changed=new Promise(resolve=>{const timer=setTimeout(()=>resolve(false),12000);socket.once('reviews:changed',data=>{clearTimeout(timer);resolve(data.productId===productId);});});
 r=await guest('catalog','/products/'+productId+'/comments','POST',{author:'Khách kiểm thử',content:'Bình luận nghiệm thu riêng cho sản phẩm QA.'});const commentId=r.data.id;record('Khách tạo bình luận',r.status===201);record('Nhận sự kiện realtime trên hosting',await changed);
 record('Người khác không sửa bình luận',(await other('catalog','/products/'+productId+'/comments/'+commentId,'PATCH',{content:'Không phải của tôi'})).status===404);
 record('Chủ bình luận sửa nội dung',(await guest('catalog','/products/'+productId+'/comments/'+commentId,'PATCH',{content:'Nội dung đã cập nhật trong kiểm thử.'})).status===200);
 record('Chủ bình luận xóa nội dung',(await guest('catalog','/products/'+productId+'/comments/'+commentId,'DELETE')).status===200);
 record('Chặn số sao ngoài giới hạn',(await shopper('catalog','/products/'+productId+'/rating','PUT',{stars:6})).status===400);
 record('Customer chấm sao hợp lệ',(await shopper('catalog','/products/'+productId+'/rating','PUT',{stars:5})).status===200);
 r=await shopper('catalog','/products/'+productId+'/reviews');record('Tổng hợp rating đúng',r.data.rating===5&&r.data.ratingCount===1);
 r=await admin('auth','/admin/users/'+user.id,'PATCH',{status:'blocked'});record('Admin khóa tài khoản QA',r.status===200);record('Khóa làm mất phiên',(await shopper('auth','/me')).status===401);
 await admin('auth','/admin/users/'+user.id,'PATCH',{status:'active'});record('Mở khóa và đăng nhập lại',(await shopper('auth','/login','POST',{email:user.email,password:process.env.HG_CUSTOMER_PASSWORD})).status===200);
 r=await admin('order','/admin/metrics?range=year&unit=quarter');record('Dashboard có số liệu doanh thu lợi nhuận',r.status===200&&Number.isFinite(r.data.revenue)&&Number.isFinite(r.data.profit));
 record('Dashboard từ chối ngày sai',(await admin('order','/admin/metrics?start=2026-02-30&end=2026-03-01')).status===400);
}catch(error){record('Quá trình thực thi hoàn tất không bị gián đoạn',false);console.error(error.message);}
finally{
 socket?.close();
 if(productId)record('Ngừng bán dữ liệu sản phẩm QA sau kiểm thử',(await admin('catalog','/admin/products/'+productId,'DELETE')).status===200);
 if(categoryId)record('Ngừng danh mục QA sau kiểm thử',(await admin('catalog','/admin/categories/'+categoryId,'PATCH',{active:false})).status===200);
 await writeFile(process.env.HG_TEST_OUTPUT??'/tmp/hypergear-report/hosted-full-tests.json',JSON.stringify({createdAt:new Date().toISOString(),rows},null,2));
 console.log(JSON.stringify({tests:rows.length,passed:rows.filter(r=>r.pass).length,failed:rows.filter(r=>!r.pass)},null,2));
 if(rows.some(r=>!r.pass))process.exitCode=1;
}
