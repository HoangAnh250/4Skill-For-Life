from pathlib import Path
exec(Path("verify.py").read_text().split("print('PASS owner")[0])
def req(method,route,body=None,status=200,user=owner):
    result=call(user,method,api+route,status,body)[0]
    print(method,route,status,flush=True)
    return result
def create(path,data):
    return req("POST",path,data,201)["id"]
prefs=req("GET","/me/preferences")
assert len(prefs["widgets"])==17
assert req("PUT","/me/preferences",prefs)==prefs
req("PUT","/me/preferences",{**prefs,"widgets":[]},422)
assert len(req("GET","/me/dashboard"))>=2
payload=dict(title="Bài kiểm tra "+uuid.uuid4().hex[:6],category="TOEIC")
course=create('/courses',payload)
c='/courses/'+course
chapter=create(c+'/chapters',dict(title='Chương 01'))
lesson_input=dict(title='Bài A',status='unpublished',allowManual=True)
lesson=create('/chapters/'+chapter+'/lessons',lesson_input)
l='/lessons/'+lesson
activity=dict(title='Video Drive',type='ACT01',required=True,estimatedSeconds=50,resources=[dict(kind='driveVideo',title='Video',url='https://drive.google.com/file/d/abcdefghijklmnopqrstuvwxyz0123456/view')])
act=create(l+'/activities',activity)
a='/activities/'+act
lesson_input['status']='published'
out=req('PUT',l,lesson_input)
assert out['activities'][0]['resources'][0]['kind']=='driveVideo'
req('PUT',a,{**activity,'resources':out['activities'][0]['resources']})
req('PUT',c+'/visibility',{'visibility':'shared'})
req('GET',c)
req('GET',c+'/library')
req('GET','/me/storage')
folder=create(c+'/folders',dict(name='Files',parentId=None))
req('PUT',c+'/flags',dict(favorite=True,archived=False))
req('PUT',c+'/order',dict(kind='lesson',itemId=lesson,parentId=chapter,index=0),204)
req('DELETE','/folders/'+folder,None,204)
trash=req('GET','/me/trash')
req('POST','/me/trash/'+next(t['id'] for t in trash if t['name']=='Files')+'/restore',None,204)

body=b'%PDF-1.4\n%%EOF\n'
file=dict(displayName='Demo',originalName='note.pdf',relativePath='one/two/note.pdf',mimeType='application/pdf',bytes=len(body),folderId=folder)
slot=req('POST',c+'/uploads',file,201)
print('slot',slot['putUrl'][:30])
import urllib.parse
def media(method,url,body=None,headers={}):
    path=urllib.parse.urlparse(url).path
    return open_session().open(urllib.request.Request(base+path,data=body,headers=headers,method=method))
with media('PUT',slot['putUrl'],body,{'Content-Type':slot['contentType']}) as r:assert r.status==204
finish='/uploads/'+slot['id']+'/complete'
asset=req('POST',finish,None,201)
assert req('POST',finish,None,201)['id']==asset['id']
assetpath='/assets/'+asset['id']
access=req('POST',assetpath+'/access',{'action':'view'})
with media('GET',access['url'],headers={'Range':'bytes=0-3'}) as r:assert r.status==206 and r.read()==b'%PDF'
print('PASS local upload + range')
doc=dict(kind='youtubeList',links=['https://youtu.be/abcde123456'],lessonId=lesson)
preview=req('POST',c+'/imports',doc,201)
imp='/imports/'+preview['id']
assert req('GET',imp)['state']=='ready'
vids=req('POST',imp+'/commit',{'rows':preview['rows']},201)
assert len(vids)==1 and vids[0]['resources'][0]['youtubeId']=='abcde123456'
req('POST',imp+'/commit',{'rows':preview['rows']},409)
pdf=req('POST',c+'/imports',dict(kind='pdf',assetId=asset['id'],lessonId=lesson),201)
req('POST','/imports/'+pdf['id']+'/commit',{'rows':pdf['rows']},201)
link=req('GET',c+'/grants')
f=open_session()
name="v2-"+uuid.uuid4().hex[:10]
profile=req("POST","/auth/register",dict(username=name,email=name+"@example.test",password=uuid.uuid4().hex,fullName="Learner test",inviteCode=config['FOURSKILL_INVITE_CODE']),200,f)
req('GET',c,None,404,f)
req('PUT',c+'/grants',dict(recipient=name,permissions=['viewer']))
req('GET',c,None,200,f)
req('POST',c+'/chapters',{'title':'Denied'},403,f)
req('GET',l,None,200,f)
req('POST',assetpath+'/access',{'action':'download'},403,f)
req('PUT',c+'/grants',dict(recipient=name,permissions=['viewer','editor']))
req('PUT',c+'/visibility',dict(visibility='public'),403,f)
req('DELETE',c+'/grants/'+profile['id'],None,204)
req('GET',l,None,404,f)
csv=b'title,prompt,a,b,answer\r\nTest,Select A,One,Two,A\r\n'
slot2=req("POST",c+'/uploads',dict(displayName='Demo',originalName='test.csv',relativePath='test.csv',mimeType='text/csv',bytes=len(csv),folderId=None),201)
with media("PUT",slot2['putUrl'],csv,{'Content-Type':slot2['contentType']}) as r:assert r.status==204
csvasset=req("POST",'/uploads/'+slot2['id']+'/complete',None,201)
csvPreview=req("POST",c+'/imports',dict(kind='csv',assetId=csvasset['id'],lessonId=lesson),201)
req('POST','/imports/'+csvPreview['id']+'/commit',{'rows':csvPreview['rows']},201)
copy=req('POST',c+'/copies',None,201)
assert copy['id']!=course
req('DELETE','/courses/'+copy['id'],None,204)
req('DELETE',c,None,204)
