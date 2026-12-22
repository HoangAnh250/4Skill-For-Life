"""Run against the isolated development database and HTTPS API."""
import http.cookiejar
import json
import pathlib
import ssl
import urllib.error
import urllib.request
import uuid

config = dict(line.strip().split('=', 1) for line in pathlib.Path('.env').read_text().splitlines() if '=' in line)
base = 'https://localhost:7248'
seed = 'e0000000-0000-4000-8000-000000000'
public, public_lesson, draft, private, private_lesson, deck, private_deck = [
    seed + suffix for suffix in ['100', '102', '105', '200', '202', '104', '203']]
# Trust exception limited to this script's loopback dev endpoint.
https = urllib.request.HTTPSHandler(context=ssl._create_unverified_context())

def open_session():
    return urllib.request.build_opener(https, urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))

def call(session, method, path, status, payload=None, headers=None):
    headers = dict(headers or {})
    encoded = json.dumps(payload).encode() if payload is not None else None
    if encoded:
        headers['Content-Type'] = 'application/json'
    request = urllib.request.Request(base + path, encoded, headers, method=method)
    try:
        response = session.open(request, timeout=12)
    except urllib.error.HTTPError as error:
        response = error
    with response:
        data = response.read()
        if response.code != status:
            raise AssertionError(f'{method} {path}: expected {status}, got {response.code}: {data[:400]!r}')
        return (json.loads(data) if data else None), response.headers

f = open_session()
api = '/api/v1'
call(f, 'GET', '/health/ready', 200)
call(f, 'GET', api + '/me', 401)
owner = open_session()
profile, headers = call(owner, 'POST', api + '/auth/login', 200, {
    'identifier':'DEMO-OWNER','password':config['FOURSKILL_OWNER_PASSWORD'],'remember':True})
assert profile['role'] == 'admin'
cookie = headers['Set-Cookie'].lower()
assert all(v in cookie for v in ['__host-4sfl=', 'secure', 'httponly', 'samesite=lax', 'path=/', 'max-age=2592000'])
assert 'domain=' not in cookie
call(owner, 'GET', api + '/courses/' + private, 200)
call(owner, 'GET', api + '/lessons/' + draft, 200)
print('PASS owner login, cookie policy and draft/private access')

name = 'verify-' + uuid.uuid4().hex[:8]
password = 'dev-' + uuid.uuid4().hex
registration = {'username':name,'email':name+'@example.test','fullName':'Học viên Sprint 1',
    'password':password,'inviteCode':config['FOURSKILL_INVITE_CODE']}
call(f,'POST',api+'/auth/register',410,{**registration,'inviteCode':'invalid-code'})
p, headers = call(f,'POST',api+'/auth/register',200,registration)
assert p['role']=='user' and 'max-age' not in headers['Set-Cookie'].lower()
assert call(f,'GET',api+'/me',200)[0]['id']==p['id']
call(f,'POST',api+'/auth/register',409,registration)
call(f,'POST',api+'/auth/logout',403,headers={'Origin':'https://unrelated.example'})
print('PASS registration, profile, invalid invite, duplicate and origin check')

courses = call(f,'GET',api+'/courses?tab=public&skill=listening&certificate=TOEIC&category=TOEIC&targetScore=750',200)[0]
assert [c['id'] for c in courses]==[public] and courses[0]['progress']['total']==1
assert call(f,'GET',api+'/courses?tab=invalid',422)[0]['errors'][0]['field']=='tab'
assert call(f,'GET',api+'/courses?q=absent',200)[0]==[]
outline = call(f,'GET',api+'/courses/'+ public,200)[0]
assert [l['id'] for ch in outline['chapters'] for l in ch['lessons']]==[public_lesson]
summary=outline['chapters'][0]['lessons'][0]
assert summary['deckIds']==[deck] and summary['cardCount']==2
lesson=call(f,'GET',api+'/lessons/'+public_lesson,200)[0]
assert lesson['runId'] is None and len(lesson['activities'])==2
assert lesson['activities'][0]['resources'][0]['resourceId']==seed+'115'
call(f,'GET',api+'/courses/'+private,404)
call(f,'GET',api+'/lessons/'+private_lesson,404)
call(f,'GET',api+'/lessons/'+draft,404)
print('PASS list, outline, lesson, metadata and access denial')

practice=call(f,'GET',api+'/me/practice-activities?source=examBank',200)[0]
assert len(practice)==1 and practice[0]['lessonId']==public_lesson
assert call(f,'GET',api+'/me/practice-activities?source=course',200)[0]==[]
decks=call(f,'GET',api+'/me/decks',200)[0]
assert [d['activityId'] for d in decks]==[deck] and decks[0]['newCount']==2 and decks[0]['dueCount']==0
batch=call(f,'GET',api+'/cards?activityIds='+deck+','+deck,200)[0]
assert len(batch)==1 and batch[0]['courseId']==public and len(batch[0]['cards'])==2
call(f,'GET',api+'/cards?activityIds='+deck+','+private_deck,403)
call(f,'GET',api+'/cards?activityIds='+','.join([deck]*51),422)
print('PASS practice, decks, ordered batch, deduplication, access and request limit')

call(f,'POST',api+'/auth/logout',204)
call(f,'GET',api+'/me',401)
call(f,'POST',api+'/auth/login',401,{'identifier':name,'password':'wrong','remember':False})
assert call(f,'POST',api+'/auth/login',200,{'identifier':registration['email'],'password':password,'remember':False})[0]['id']==p['id']
print('PASS logout invalidates session, password and email login')
