# JSON -> Firestore REST values, and writing docs as the old version did
import json, urllib.request
def val(v):
    if v is None: return {'nullValue':None}
    if isinstance(v,bool): return {'booleanValue':v}
    if isinstance(v,int): return {'integerValue':str(v)}
    if isinstance(v,float): return {'doubleValue':v}
    if isinstance(v,str): return {'stringValue':v}
    if isinstance(v,list): return {'arrayValue':{'values':[val(x) for x in v]}}
    if isinstance(v,dict): return {'mapValue':{'fields':{k:val(x) for k,x in v.items()}}}
    raise TypeError(type(v))
def put(path, fields, raw=None):
    body={'fields':{k:val(v) for k,v in fields.items()}}
    if raw: body['fields'].update(raw)
    req=urllib.request.Request('http://127.0.0.1:8080/v1/projects/demo-ec/databases/(default)/documents/'+path, data=json.dumps(body).encode(), method='PATCH', headers={'Content-Type':'application/json','Authorization':'Bearer owner'})
    return json.loads(urllib.request.urlopen(req).read())
