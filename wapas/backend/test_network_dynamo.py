"""DynamoDB + S3 path of the Network API, against moto (no AWS calls).

Needs boto3 and moto: /home/claude/venv/bin/python backend/test_network_dynamo.py
Not part of `npm test` because moto is a dev-only dependency.
"""
from __future__ import annotations

import base64
import hashlib
import os
import sys
import unittest
from pathlib import Path

os.environ.update(AWS_DEFAULT_REGION="ap-south-1", AWS_ACCESS_KEY_ID="testing", AWS_SECRET_ACCESS_KEY="testing",
                  AWS_SESSION_TOKEN="testing")
os.environ.pop("AWS_CA_BUNDLE", None)
sys.path.insert(0, str(Path(__file__).resolve().parent))

import boto3  # noqa: E402
from moto import mock_aws  # noqa: E402

import network  # noqa: E402
import test_network as t  # noqa: E402


@mock_aws
class DynamoPath(unittest.TestCase):
    def setUp(self) -> None:
        ddb = boto3.client("dynamodb")
        ddb.create_table(TableName="net", BillingMode="PAY_PER_REQUEST",
                         AttributeDefinitions=[{"AttributeName": "pk", "AttributeType": "S"},
                                               {"AttributeName": "sk", "AttributeType": "S"}],
                         KeySchema=[{"AttributeName": "pk", "KeyType": "HASH"},
                                    {"AttributeName": "sk", "KeyType": "RANGE"}])
        boto3.client("s3").create_bucket(Bucket="net-evidence",
                                         CreateBucketConfiguration={"LocationConstraint": "ap-south-1"})
        network.now = t.Clock()
        network.reset(network.DynamoStore("net", "net-evidence"))

    def tearDown(self) -> None:
        network.reset()

    def test_pairing_code_can_be_consumed_once(self) -> None:
        owner = t.account("web")
        status, issued = t.call("POST", "/v1/devices/pair-codes", token=owner["device_token"])
        self.assertEqual(status, 201)
        body = {"code": issued["code"], "device": {"platform": "android"}}
        status, linked = t.call("POST", "/v1/devices/pair", body)
        self.assertEqual(status, 201)
        self.assertEqual(linked["account_id"], owner["account_id"])
        self.assertEqual(t.call("POST", "/v1/devices/pair", body)[0], 404)

    def test_full_flow_on_dynamodb(self) -> None:
        a, b, viewer = t.account(), t.account("extension"), t.account("web")
        ind = {"type": "url", "value": t.DEMO["phish_url"]}
        s1, r1 = t.report(a["device_token"], ind, related=[{"type": "phone", "value": t.DEMO["phone"]}])
        s2, r2 = t.report(a["device_token"], ind)
        self.assertEqual((s1, s2, r2["duplicate"]), (201, 200, True))
        _, r3 = t.report(b["device_token"], ind, platform="extension")
        self.assertEqual(r3["indicator_status"]["status"], "suspicious")
        _, feed = t.call("GET", "/v1/intel/feed", token=viewer["device_token"])
        self.assertEqual({i["type"] for i in feed["indicators"]}, {"url", "domain"})
        _, ch = t.call("GET", "/v1/intel/chains", query={"type": "phone", "value": t.DEMO["phone"]},
                       token=viewer["device_token"])
        self.assertEqual([lk["relation"] for lk in ch["links"]], ["same_report"])
        # idempotency via conditional write
        h = {"idempotency-key": "idem-key-0001"}
        body = {"title": "t", "source_platform": "android"}
        s1, i1 = t.call("POST", "/v1/incidents", body, token=a["device_token"], headers=h)
        s2, i2 = t.call("POST", "/v1/incidents", body, token=a["device_token"], headers=h)
        self.assertEqual((s1, s2, i1["incident_id"]), (201, 200, i2["incident_id"]))
        # image evidence goes to S3, hash survives the round trip
        s, ev = t.call("POST", f"/v1/incidents/{i1['incident_id']}/evidence",
                       {"kind": "screenshot", "content_base64": base64.b64encode(t.PNG).decode(),
                        "mime_type": "image/png", "source_platform": "android"}, token=a["device_token"])
        self.assertEqual(s, 201)
        keys = [o["Key"] for o in boto3.client("s3").list_objects_v2(Bucket="net-evidence").get("Contents", [])]
        self.assertEqual(len(keys), 1)
        _, cap = t.call("GET", f"/v1/incidents/{i1['incident_id']}/capsule", token=a["device_token"])
        raw = base64.b64decode(cap["evidence"][0]["content_base64"])
        self.assertEqual(hashlib.sha256(raw).hexdigest(), ev["sha256"])
        # other account cannot read it
        self.assertEqual(t.call("GET", f"/v1/incidents/{i1['incident_id']}", token=b["device_token"])[0], 404)
        # deleting the account removes its items and S3 objects
        self.assertEqual(t.call("DELETE", "/v1/account", token=a["device_token"])[0], 204)
        self.assertEqual(boto3.client("s3").list_objects_v2(Bucket="net-evidence").get("KeyCount"), 0)
        items = boto3.client("dynamodb").scan(TableName="net")["Items"]
        self.assertFalse([i for i in items if a["account_id"] in str(i)])
        self.assertEqual(t.call("GET", "/v1/indicators/lookup", query={"type": "url", "value": t.DEMO["phish_url"]})[1]["status"],
                         "unverified_report")


if __name__ == "__main__":
    unittest.main(verbosity=1)
